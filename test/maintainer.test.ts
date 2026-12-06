// The reporting profiles. --profile ci, the default, keeps the reports of the published version: test/golden.test.ts
// compares them with and without it. --profile maintainer writes the Markdown report of src/maintainer.ts from the same
// audit, with the same exit code, and refuses the formats that it does not write.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as api from '../src/index.ts';
import { HELP, main } from '../src/main.ts';
import type { InputDetails } from '../src/details.ts';
import { maintainerReport } from '../src/maintainer.ts';
import { auditInputsWithDetails } from '../src/report.ts';
import { EXAMPLE, example } from './example.ts';
import { zip } from './zip.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ORACLE = 'test/data/oracle-extension';
const DARK = `${ORACLE}/themes/dark.json`;
const FIXTURES = 'test/data/golden/fixtures';
const EXCEPTIONS = `${FIXTURES}/exceptions.json`;
const PRECISION = `${FIXTURES}/precision.json`;
const MAINTAINER = ['--profile', 'maintainer'];

async function run(args: readonly string[], cwd = ROOT) {
  let out = '';
  let err = '';
  const code = await main(args, { out: (text) => { out += text; }, err: (text) => { err += text; } }, cwd);
  return { code, out, err };
}

/** Inputs and options of every kind: modes, configurations, exit codes 0, 1 and 2, several inputs, fatal errors. */
const CASES: readonly (readonly string[])[] = [
  [DARK], [DARK, '--strict'], [ORACLE], [ORACLE, '--strict'],
  ['--config', EXCEPTIONS, ORACLE], ['--config', EXCEPTIONS, ORACLE, '--strict'], [`--config=${PRECISION}`, ORACLE],
  [`${FIXTURES}/variety`, '--strict'], [`${FIXTURES}/extension`],
  [`${ORACLE}/themes/hc-dark.json`, 'test/data/365/themes/365-01-hc-dark-theme.json'],
  ['missing'], ['--config', 'missing.json', ORACLE], ['--config', `${FIXTURES}/invalid-config.json`, ORACLE],
];

test('the ci profile is the default: given before or after the inputs, in either form, it changes nothing', async () => {
  for (const args of [...CASES, [ORACLE, '--json'], [ORACLE, '--format', 'markdown', '--strict'], ['--json', '--config', EXCEPTIONS, ORACLE]]) {
    const implicit = await run(args);
    for (const explicit of [['--profile', 'ci', ...args], [...args, '--profile=ci'], ['--profile=ci', ...args, '--profile', 'ci']]) {
      assert.deepEqual(await run(explicit), implicit, explicit.join(' '));
    }
  }
});

test('the maintainer profile writes Markdown by default, and accepts --format markdown', async () => {
  const report = await run([DARK, ...MAINTAINER]);
  assert.equal(report.code, 1);
  assert.equal(report.err, '');
  assert.ok(report.out.startsWith('# Accessibility review: Oracle Dark\n'));
  for (const args of [[DARK, '--profile=maintainer'], [...MAINTAINER, '--format', 'markdown', DARK], [DARK, '--format=markdown', '--profile', 'maintainer'], [...MAINTAINER, DARK, ...MAINTAINER]]) {
    assert.deepEqual(await run(args), report, args.join(' '));
  }
  assert.notEqual(report.out, (await run([DARK, '--format', 'markdown'])).out);
});

test('the maintainer profile refuses the other formats, and says how to get the standard JSON report', async () => {
  const cases: [string[], string][] = [
    [[...MAINTAINER, '--json'], 'json'], [['--json', ...MAINTAINER], 'json'], [[...MAINTAINER, '--format', 'json'], 'json'],
    [['--format=json', '--profile=maintainer'], 'json'], [[...MAINTAINER, '--format', 'text'], 'text'], [['--format=text', ...MAINTAINER], 'text'],
  ];
  for (const [args, format] of cases) {
    const message = `The maintainer profile writes Markdown only, not ${format}. Use the ci profile, the default, for the text report or for the standard JSON report: --format json (or --json) without --profile maintainer`;
    assert.deepEqual(await run([...args, DARK]), { code: 2, out: '', err: `${message}\n\n${HELP}` }, args.join(' '));
  }
});

test('an unknown, missing or contradictory profile is a usage error, with exit code 2', async () => {
  const cases: [string[], string][] = [
    [['--profile', 'expert', DARK], 'Unknown profile: expert (ci or maintainer)'],
    [['--profile=CI', DARK], 'Unknown profile: CI (ci or maintainer)'],
    [['--profile=', DARK], '--profile needs ci or maintainer'],
    [[DARK, '--profile'], '--profile needs ci or maintainer'],
    [['--profile', '--strict', DARK], '--profile needs ci or maintainer'],
    [['--profile', 'ci', '--profile=maintainer', DARK], 'Conflicting profiles: ci and maintainer'],
    [[...MAINTAINER, '--json', '--format', 'markdown', DARK], 'Conflicting report formats: json and markdown'],
    [[...MAINTAINER, '--colors', DARK], 'Unknown option: --colors'],
  ];
  for (const [args, message] of cases) assert.deepEqual(await run(args), { code: 2, out: '', err: `${message}\n\n${HELP}` }, args.join(' '));
  assert.deepEqual(await run(['--profile', 'expert', '--help']), { code: 0, out: HELP, err: '' });
  assert.deepEqual(await run(MAINTAINER), { code: 2, out: '', err: HELP });
  assert.match(HELP, /\n {2}--profile <ci\|maintainer>\n {17}Choose the report profile \(ci by default\)/);
});

test('both profiles give the same exit code, and the same errors, for every input, mode and configuration', async () => {
  for (const args of CASES) {
    const ci = await run(args);
    const maintainer = await run([...args, ...MAINTAINER]);
    assert.equal(maintainer.code, ci.code, args.join(' '));
    if (ci.out === '') assert.deepEqual(maintainer, ci, args.join(' '));
    else assert.equal(maintainer.err, ci.err, args.join(' '));
  }
});

test('the maintainer report is deterministic', async () => {
  for (const args of [[ORACLE, ...MAINTAINER], ['--config', EXCEPTIONS, ORACLE, '--strict', ...MAINTAINER]]) {
    assert.equal((await run(args)).out, (await run(args)).out);
  }
});

/** The lines of a part of the report, from its heading to the next one of the same level or above. */
function part(markdown: string, heading: string): string {
  const level = /^#+/.exec(heading)?.[0].length ?? 0;
  const lines = markdown.split('\n');
  const start = lines.indexOf(heading);
  assert.ok(start >= 0, `no ${heading}`);
  const end = lines.findIndex((line, i) => i > start && (/^#+(?= )/.exec(line)?.[0].length ?? 9) <= level);
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

const SECTIONS = ['At a glance', 'Where to start', 'What already works well', 'Contrast opportunities', 'Color distinction observations', 'Additional observations'];
const COMMON = ['Understanding the findings', 'Methodology and limitations', 'Technical audit result', 'How to reproduce this review'];

test('one theme has one level of parts, in the order of reading, with the technical result near the end', async () => {
  const { out } = await run([DARK, ...MAINTAINER]);
  assert.deepEqual(out.split('\n').filter((line) => /^##? /.test(line)), ['# Accessibility review: Oracle Dark', ...[...SECTIONS, ...COMMON].map((title) => `## ${title}`)]);
  assert.ok(out.startsWith(`# Accessibility review: Oracle Dark

This review is designed to help the maintainers of this theme explore opportunities to improve accessibility while preserving the theme's visual identity.

It highlights what already works well, measured contrast results, color distinctions that may deserve attention, and the sources of the colors involved.

The findings are based on automated measurements and simulations. They are intended to support informed design decisions, not to judge the theme or certify its accessibility. They ask for no change.

- **Theme:** Oracle Dark, dark, in \`dark.json\`.
- **Extension:** \`vscode-theme-audit.vscode-theme-audit-oracle 0.0.0\`.
- **Source:** the theme file \`dark.json\`.
`));
  const two = (await run([ORACLE, ...MAINTAINER])).out;
  assert.match(two, /\nThis review is designed to help the maintainers of these themes explore opportunities to improve accessibility while preserving the visual identity of each theme\.\n/);
  assert.match(two, / not to judge the themes or certify their accessibility\. They ask for no change\.\n/);
  // The status of the engine is in the technical part only, and is the one of the ci profile
  assert.equal(out.split('FAIL').length, 2);
  const technical = part(out, '## Technical audit result');
  const { report } = await auditInputsWithDetails([DARK], { version: 'test', cwd: ROOT });
  assert.match(technical, /\n- \*\*Status:\*\* FAIL, exit code 1, the same for every profile\.\n- \*\*Themes:\*\* 1, 1 with failures, 0 that cannot be read\.\n/);
  assert.ok(technical.includes(`\n- **Failures:** ${String(report.summary.failures)}: ${String(report.themes[0]?.summary?.failed)} failed checks, ${String(report.themes[0]?.summary?.confused)} pair–vision results under the minimum.`));
});

test('several themes have a table with their own numbers and links, then each its parts, and the method once', async () => {
  const { out } = await run([ORACLE, `${ORACLE}/themes/dark.json`, ...MAINTAINER]);
  const titles = ['Oracle Light (light)', 'Oracle Dark (dark)', 'Oracle High Contrast Dark (high contrast dark)', 'Oracle High Contrast Light (high contrast light)', 'Oracle Dark (dark)'];
  assert.deepEqual(out.split('\n').filter((line) => line.startsWith('## ')), [...titles.map((title, i) => `## ${String(i + 1)}. ${title}`), ...COMMON.map((title) => `## ${title}`)]);
  for (const title of SECTIONS) assert.equal(out.split(`\n### ${title}\n`).length - 1, 5, title);
  for (const i of [1, 2, 3, 4, 5]) assert.ok(out.includes(`](#theme-${String(i)})`) && out.split(`<a id="theme-${String(i)}"></a>`).length === 2, String(i));
  for (const id of ['understanding', 'methodology', 'technical', 'reproduce']) assert.ok(out.includes(`](#${id})`) && out.split(`<a id="${id}"></a>`).length === 2, id);
  // Two themes with one name keep their own files and numbers
  const rows = out.split('\n').filter((line) => /^\| \d \|/.test(line));
  assert.match(rows[1] ?? '', /^\| 2 \| \[Oracle Dark\]\(#theme-2\) \| dark \| `themes\/dark\.json` \| 15 of 246 \| 21 of 37 \|$/);
  assert.match(rows[4] ?? '', /^\| 5 \| \[Oracle Dark\]\(#theme-5\) \| dark \| `dark\.json` \| 15 of 246 \| 21 of 37 \|$/);
  const strict = await run([ORACLE, '--strict', ...MAINTAINER]);
  assert.ok(strict.out.includes('| dark | `themes/dark.json` | 3 of 15 | 0 of 0 |'), 'nothing measured is not zero below');
});

test('Where to start links to a unique Before changing a color anchor in its own theme', async () => {
  const { out } = await run([DARK, DARK, 'test/data/365/themes/365-01-hc-light-theme.json', ...MAINTAINER]);
  assert.equal(out.split('\n### Where to start\n').length - 1, 2);
  const anchors = [...out.matchAll(/<a id="([^"]*before-changing)"><\/a>/g)].map((match) => match[1]);
  assert.deepEqual(anchors, ['theme-1-before-changing', 'theme-2-before-changing']);
  for (const i of [1, 2]) {
    const theme = part(out, `## ${String(i)}. Oracle Dark (dark)`);
    assert.ok(theme.includes(`[before changing a color](#theme-${String(i)}-before-changing)`));
    assert.ok(theme.includes(`<a id="theme-${String(i)}-before-changing"></a>\n\n#### Before changing a color`));
  }
  assert.doesNotMatch(part(out, '## 3. 365 01-January High Contrast Light (high contrast light)'), /Where to start|before-changing/);
});

test('the identification gives the extension, the configuration and what was audited, without the folders of the computer', async () => {
  const folder = (await run([ORACLE, ...MAINTAINER])).out;
  assert.ok(folder.startsWith('# Accessibility review: `vscode-theme-audit.vscode-theme-audit-oracle 0.0.0`\n'));
  assert.match(folder, /\n- \*\*Source:\*\* the extension folder `oracle-extension`\.\n- \*\*Audited with:\*\* [^\n]*vscode-theme-audit[^\n]* `\d+\.\d+\.\d+`,? and the colors of VS Code `1\.147\.0`, in general mode, without configuration\.\n/);
  assert.match((await run([DARK, '--strict', '--config', PRECISION, ...MAINTAINER])).out, /, in strict mode, with the configuration `precision\.json`\.\n/);
  assert.match((await run([`${FIXTURES}/extension`, ...MAINTAINER])).out, /, in general mode, with the configuration `\.vscode-theme-audit\.json` of the extension\.\n/);
  const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-maintainer-'));
  try {
    const manifest = { name: 'n', publisher: 'p', version: '1.0.0', contributes: { themes: ['ok', 'missing', 'loop', 'syntax'].map((name) => ({ label: name, uiTheme: 'vs-dark', path: `./themes/${name}.json` })) } };
    const vsix = zip({
      'extension/package.json': JSON.stringify(manifest), 'extension/themes/ok.json': '{ "colors": { "editor.background": "#1E1E2E", "button.background": "blue" } }',
      'extension/themes/missing.json': '{ "include": "./none.json" }', 'extension/themes/loop.json': '{ "include": "./loop.json" }', 'extension/themes/syntax.json': '{',
    });
    writeFileSync(join(temp, 'a theme.vsix'), vsix);
    mkdirSync(join(temp, 'work'));
    // From another folder, the paths of the report start with ../ : this one gives the names that a maintainer knows
    const { out, code } = await run([join(temp, 'a theme.vsix'), ...MAINTAINER], join(temp, 'work'));
    assert.equal(code, 2);
    for (const hidden of [temp, tmpdir(), 'vscode-theme-audit-', '../', homedir()]) assert.ok(!out.replaceAll('https://github.com/mickaellherminez/vscode-theme-audit', '').includes(hidden), hidden);
    assert.ok(out.includes('| `themes/ok.json` |'));
    assert.match(out, /\n {2}- missing: themes&#47;none&#46;json&#58; cannot be read &#40;ENOENT/);
    assert.match(out, /\n {2}- loop: includes itself &#40;themes&#47;loop&#46;json/);
    const sha256 = createHash('sha256').update(vsix).digest('hex');
    assert.ok(out.includes(`\n- \`a theme.vsix\`: SHA-256 \`${sha256}\`, which covers the whole \`.vsix\` file.\n`));
    assert.ok(out.includes(" 'path/to/a theme.vsix' --profile maintainer > review.md\n"));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

/** The commands of a review, without `npx vscode-theme-audit@x` or `node src/cli.ts`, as a POSIX shell reads their words. */
function commands(markdown: string): { tool: string; args: string[] }[] {
  const lines = part(markdown, '## How to reproduce this review').split('\n```')[1]?.split('\n').slice(1) ?? [];
  return lines.map((line) => {
    const words = [...(line.split(' > ')[0] ?? '').matchAll(/'([^']*)'|\S+/g)].map((match) => match[1] ?? match[0]);
    return { tool: words.slice(0, 2).join(' '), args: words.slice(2) };
  });
}

test('the commands to get the review again are accepted, and give it', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-commands-'));
  try {
    // Names with spaces and special characters, a .vsix, and two files with the same name in two folders
    const theme = JSON.stringify({ name: 'T', type: 'dark', colors: { 'editor.background': '#1E1E2E', 'editorLineNumber.foreground': '#585B70' } });
    for (const folder of ['one', 'two', 'my theme (v2) & co']) mkdirSync(join(temp, folder));
    for (const file of ['one/theme.json', 'two/theme.json', 'my theme (v2) & co/dark $HOME; #1.json']) writeFileSync(join(temp, file), theme);
    const manifest = { name: 'n', publisher: 'p', version: '1.0.0', contributes: { themes: [{ label: 'T', uiTheme: 'vs-dark', path: './t.json' }] } };
    writeFileSync(join(temp, 'my theme (v2) & co/package.json'), JSON.stringify({ ...manifest, contributes: { themes: [{ label: 'T', uiTheme: 'vs-dark', path: './dark $HOME; #1.json' }] } }));
    writeFileSync(join(temp, 'p.n-1.0.0.vsix'), zip({ 'extension/package.json': JSON.stringify(manifest), 'extension/t.json': theme }));
    const cases: [string[], Record<string, string>][] = [
      [[DARK], { 'path/to/dark.json': DARK }], [[ORACLE], { 'path/to/oracle-extension': ORACLE }], [[DARK, '--strict'], { 'path/to/dark.json': DARK }],
      // A configuration given with --config, then the one that the command finds by itself
      [[ORACLE, '--config', EXCEPTIONS, '--strict'], { 'path/to/oracle-extension': ORACLE, 'path/to/exceptions.json': EXCEPTIONS }],
      [[`${FIXTURES}/extension`], { 'path/to/extension': `${FIXTURES}/extension` }],
      [[join(temp, 'p.n-1.0.0.vsix')], { 'path/to/p.n-1.0.0.vsix': join(temp, 'p.n-1.0.0.vsix') }],
      [[join(temp, 'my theme (v2) & co')], { 'path/to/my theme (v2) & co': join(temp, 'my theme (v2) & co') }],
      [[join(temp, 'my theme (v2) & co/dark $HOME; #1.json')], { 'path/to/dark $HOME; #1.json': join(temp, 'my theme (v2) & co/dark $HOME; #1.json') }],
      [[DARK, ORACLE], { 'path/to/dark.json': DARK, 'path/to/oracle-extension': ORACLE }],
      [[join(temp, 'one/theme.json'), DARK, join(temp, 'two/theme.json')], { 'path/to/input-1/theme.json': join(temp, 'one/theme.json'), 'path/to/dark.json': DARK, 'path/to/input-3/theme.json': join(temp, 'two/theme.json') }],
    ];
    for (const [args, files] of cases) {
      const first = (await run([...args, ...MAINTAINER])).out;
      const [review, json, ...others] = commands(first);
      assert.ok(review && json && others.length === 0, args.join(' '));
      assert.deepEqual([...review.args, ...json.args].filter((word) => word.startsWith('path/to/')), [...Object.keys(files), ...Object.keys(files)], args.join(' '));
      const real = (words: string[]) => run(words.map((word) => files[word] ?? word));
      assert.deepEqual(await real(review.args), { ...await run([...args, ...MAINTAINER]), out: first }, args.join(' '));
      assert.equal((await real(json.args)).out, (await run([...args, '--json'])).out, args.join(' '));
      const automatic = args[0] === `${FIXTURES}/extension`;
      assert.equal(first.includes('\n- The configuration is the `.vscode-theme-audit.json` of the extension, which the command finds by itself.\n'), automatic);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('the commands name a version that has this profile, or say that none is published', async () => {
  const review = async (version: string, inputs?: InputDetails[]) => {
    const { report, details } = await auditInputsWithDetails([DARK], { version, cwd: ROOT });
    if (inputs) details.inputs = inputs;
    return maintainerReport(report, details);
  };
  // The method is the one of the version that wrote the review, at its tag
  const method = (out: string) => [...new Set([...out.matchAll(/\/blob\/([^/]+)\/docs\/checks\.md#where-the-minimums-come-from\)/g)].map((match) => match[1]))];
  for (const version of ['0.2.1', '0.1.0', 'test']) {
    const out = await review(version);
    assert.ok(out.includes(`\n- **Audited with:** a development version of vscode-theme-audit, after \`${version}\`, and the colors`), version);
    assert.ok(out.includes('\nThis review was written by a development version: no published version has `--profile maintainer` yet.'), version);
    assert.deepEqual(commands(out).map(({ tool }) => tool), ['node src/cli.ts', 'node src/cli.ts']);
    assert.ok(!out.includes('npx'), version);
    assert.deepEqual(method(out), ['main'], version);
  }
  for (const version of ['0.2.2', '0.2.10', '0.3.0', '1.0.0']) {
    const out = await review(version);
    assert.ok(out.includes(`\n- **Audited with:** vscode-theme-audit \`${version}\` and the colors`), version);
    assert.deepEqual(commands(out).map(({ tool }) => tool), [`npx vscode-theme-audit@${version}`, `npx vscode-theme-audit@${version}`]);
    assert.ok(!out.includes('development version'), version);
    assert.deepEqual(method(out), [`v${version}`]);
  }
  // Open VSX: the version found, even when the command did not give one
  const openVsx = await review('0.2.2', [{ kind: 'open-vsx', name: 'open-vsx:someone.theme@1.2.3', sha256: 'abc' }]);
  assert.match(openVsx, /\nnpx vscode-theme-audit@0\.2\.2 open-vsx:someone\.theme@1\.2\.3 --profile maintainer > review\.md\n/);
  assert.match(openVsx, /\n- `open-vsx:someone\.theme@1\.2\.3`: SHA-256 `abc`, which covers the whole `\.vsix` file that Open VSX serves for this version\.\n/);
  assert.ok(!openVsx.includes('path/to'));
  // A name that cannot be written in a command gives no command
  for (const name of ["it's.vsix", 'a`b.vsix', 'a\nb.vsix']) assert.deepEqual(commands(await review('0.2.2', [{ kind: 'vsix', name, sha256: 'def' }])), [], name);
});

test('files with the same name stay distinct, and a path outside what was audited keeps its name only', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-names-'));
  try {
    // A theme that includes two base.json of the extension, then a file outside it
    const write = (file: string, content: object) => {
      mkdirSync(join(temp, file, '..'), { recursive: true });
      writeFileSync(join(temp, file), JSON.stringify(content));
    };
    write('theme/package.json', { name: 'n', publisher: 'p', version: '1.0.0', contributes: { themes: [{ label: 'T', uiTheme: 'vs-dark', path: './themes/dark.json' }, { label: 'Broken', uiTheme: 'vs-dark', path: './themes/broken.json' }] } });
    write('theme/themes/dark.json', { include: './base.json', colors: { 'editor.background': '#1E1E2E' } });
    write('theme/themes/base.json', { include: '../shared/base.json', colors: { 'editorLineNumber.foreground': '#585B70' } });
    write('theme/shared/base.json', { include: '../../client-secret/relative.json', colors: { 'tab.inactiveForeground': '#585B70', 'tab.inactiveBackground': '#1E1E2E' } });
    write('client-secret/relative.json', { colors: { 'sideBar.foreground': '#585B70', 'sideBar.background': '#1E1E2E', 'button.background': 'blue' } });
    write('theme/themes/broken.json', { include: '../../client-secret/none.json' });
    write('work/x.json', {});
    for (const [input, cwd] of [['theme', temp], [join(temp, 'theme'), join(temp, 'work')], ['../theme', join(temp, 'work')]] as const) {
      const { out } = await run([input, ...MAINTAINER], cwd);
      for (const included of ['`editorLineNumber.foreground` (set by `themes/base.json`, which the theme includes)', '`tab.inactiveForeground` (set by `shared/base.json`, which the theme includes)', '`sideBar.foreground` (set by `relative.json`, which the theme includes)']) assert.ok(out.includes(included), included);
      for (const hidden of [temp, 'client-secret', '../', '..&#47;', '\\', homedir(), tmpdir()]) assert.ok(!out.includes(hidden), `${input}: ${hidden}`);
      assert.match(out, /\n {2}- T: [^\n]*button&#46;background/);
      assert.match(out, /\n {2}- Broken: none&#46;json&#58; cannot be read/);
    }
    // The names of Windows, on every system
    const { report, details } = await auditInputsWithDetails(['theme'], { version: 'test', cwd: temp });
    const [theme, broken] = report.themes;
    const [known, unread] = details.themes;
    const [input] = details.inputs;
    assert.ok(theme && broken && known && unread && input);
    input.name = 'C:\\Users\\jo\\theme';
    theme.file = 'C:\\Users\\jo\\theme\\themes\\dark.json';
    known.files = [theme.file, 'C:\\Users\\jo\\theme\\themes\\base.json', 'C:\\Users\\jo\\theme\\shared\\base.json', 'D:\\client-secret\\relative.json'];
    theme.warnings = ['D:\\client-secret\\relative.json: "button.background" is not a hexadecimal color ("blue"): VS Code shows #FF0000'];
    const windows = maintainerReport(report, details);
    assert.ok(windows.includes('| `themes/dark.json` |') && windows.includes('(set by `themes/base.json`, which') && windows.includes('(set by `shared/base.json`, which') && windows.includes('(set by `relative.json`, which'));
    for (const hidden of ['client-secret', 'Users', 'C:', 'D:', 'C&#58;', 'D&#58;']) assert.ok(!windows.includes(hidden), hidden);
    // Two files outside, with one name: their places tell them apart
    known.files = [theme.file, 'D:\\a\\base.json', 'E:\\b\\base.json', 'D:\\client-secret\\relative.json'];
    const twins = maintainerReport(report, details);
    assert.ok(twins.includes('(set by `base.json (file 2)`, which') && twins.includes('(set by `base.json (file 3)`, which'));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('the method says what VS Code does to the text of the terminal and to the text found, where the audit follows it', async () => {
  const method = async (...args: string[]) => part((await run([DARK, ...args, ...MAINTAINER])).out, '## Methodology and limitations').split('\n');
  const [general, strict] = [await method(), await method('--strict')];
  const about = (lines: string[], subject: string) => lines.filter((line) => line.startsWith(`- **${subject}**`));
  assert.deepEqual(about(general, 'Terminal text'), ['- **Terminal text** is measured after the minimum contrast of VS Code (4.5 by default), also when it is selected. VS Code makes this correction, not the theme: the color of the theme can have less contrast than the one measured.']);
  // What VS Code shows by default is measured, and the review names the other displays. Strict mode measures the classic one
  const [display = '', ...others] = about(general, 'The interface');
  assert.ok(others.length === 0 && display.startsWith('- **The interface** is measured as VS Code `1.147.0` shows it by default: with its Modern UI (`workbench.experimental.modernUI`), its default tab style and its AI features. '), display);
  for (const part of ['the tabs, the panel and section titles, the Activity Bar, the unstyled text of the debug console and the background of the Command Center.', 'The Command Center also changes without the AI features.', 'This review does not measure these other displays.']) {
    assert.ok(display.includes(part), part);
  }
  assert.deepEqual(about(strict, 'The interface'), []);
  assert.deepEqual(about(general, 'Find matches'), ['- **Find matches** have the text color that the theme gives them: `editor.findMatchForeground` for the current one, and `editor.findMatchHighlightForeground` for the others. Without it, VS Code keeps the syntax colors there, and only the text color of the editor is measured, not each syntax color.']);
  // Strict mode measures neither: its method does not change
  assert.deepEqual(about(strict, 'Terminal text'), ['- **Terminal text** is measured as the theme sets it, in strict mode.']);
  assert.deepEqual(about(strict, 'Find matches'), []);
});

test('the method names the editor-background approximation for transparent status bar items in both modes', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'audit-transparency-'));
  const file = join(temp, 'theme.json');
  writeFileSync(file, JSON.stringify({ type: 'hcLight', colors: {
    'editor.background': '#101010', 'editor.foreground': '#EEEEEE', 'statusBar.background': '#0000FF',
    'statusBarItem.remoteForeground': '#FFFFFF', 'statusBarItem.remoteBackground': '#FF000080',
    'statusBarItem.prominentForeground': '#FFFFFF', 'statusBarItem.prominentBackground': '#FF000080',
    'statusBarItem.prominentHoverBackground': '#FF000080',
    'statusBarItem.warningForeground': '#FFFFFF', 'statusBarItem.warningBackground': '#FF000080',
  } }));
  try {
    for (const strict of [false, true]) {
      const { report, details } = await auditInputsWithDetails([file], { strict, version: '0.2.2', cwd: temp });
      const checks = report.themes[0]?.checks?.filter(({ label }) => /^statusBarItem\./.test(label));
      assert.ok(checks);
      assert.equal(checks.length, 4);
      for (const check of checks) assert.deepEqual(check.colors, ['#FFFFFF', '#880808'], check.label);
      const review = maintainerReport(report, details);
      const lines = review.split('\n').filter((line) => line.startsWith('- **Transparent colors**'));
      assert.deepEqual(lines, ['- **Transparent colors** are composed over the background chosen by each check. This can be an approximation: transparent status bar item backgrounds are composed over `editor.background`, rather than the status bar. A highlighted line, a selection or a moved view can put another color behind them.']);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('a theme that cannot be read says so, and nothing else about its colors', async () => {
  const { out, code } = await run([`${FIXTURES}/extension`, ...MAINTAINER]);
  assert.equal(code, 2);
  assert.match(out, /\n\| 2 \| \[Golden Broken\]\(#theme-2\) \| light \| `themes\/broken\.json` \| cannot be read \| cannot be read \|\n/);
  assert.match(part(out, '## 2. Golden Broken (light)'), /^\nThis theme could not be read, so this review has no measure for it: VS Code cannot parse this JSON&#58; [^\n]+\.\n/);
  assert.match(out, /\n- \*\*Status:\*\* ERROR, exit code 2, the same for every profile\.\n/);
});

test('the variety between themes is a part of its own in strict mode, with each comparison', async () => {
  const { out } = await run([`${FIXTURES}/variety`, '--strict', ...MAINTAINER]);
  const variety = part(out, '## Variety between the themes');
  assert.match(variety, /\n\*\*variety, dark: 2 themes compared\.\*\*\n/);
  assert.match(variety, /\n\| `editor\.background` \| 8 \| 13\.9 \| `themes\/365-01-dark-theme\.json` and `themes\/365-07-dark-theme\.json` \|\n/);
  assert.match(variety, /Every comparison is at or above its minimum\./);
  assert.ok(!(await run([`${FIXTURES}/variety`, ...MAINTAINER])).out.includes('Variety between the themes'));
  // Two copies of one theme have no variety: each failure of the report is there
  const { report, details } = await auditInputsWithDetails([`${FIXTURES}/variety`], { version: 'test', cwd: ROOT, strict: true });
  const [first] = report.variety;
  assert.ok(first);
  first.failures = ['one | failure', 'another <b>one</b>'];
  assert.match(part(maintainerReport(report, details), '## Variety between the themes'), /\n- one &#124; failure\n- another &#60;b&#62;one&#60;&#47;b&#62;$/m);
});

test('a large report is complete: it is never truncated', async () => {
  const { out } = await run(['test/data/365', ...MAINTAINER]);
  assert.equal(out.split('\n').filter((line) => /^## \d+\. /.test(line)).length, 48);
  assert.ok(Buffer.byteLength(out) > 60_000, 'larger than the limit of the ci profile');
  assert.ok(out.endsWith('differ between versions of Node.js and between systems.\n'));
  assert.doesNotMatch(out, /truncated|undefined|\[object|NaN/);
});

test('the text of themes, warnings, errors and configurations stays inert in Markdown', async () => {
  const { report, details } = await auditInputsWithDetails([`${FIXTURES}/extension`], { version: 'test', cwd: ROOT });
  const [readable, broken] = report.themes;
  const [known, unread] = details.themes;
  const [input] = details.inputs;
  assert.ok(readable && broken && input && known && unread);
  const hostile = '@team <img src=x> [link](https://example.com) `code` | cell\n# title';
  input.name = hostile;
  known.extension = { publisher: hostile, name: hostile, version: hostile };
  readable.label = hostile;
  readable.config = hostile;
  readable.warnings.push(hostile);
  readable.file = hostile;
  for (const check of readable.checks ?? []) if (check.ignored !== undefined) check.ignored = hostile;
  broken.label = 'www.example.com';
  unread.error = hostile;
  const markdown = maintainerReport(report, details);
  for (const raw of ['@team', '<img', '[link]', '`code`', '| cell', '\n# title', '[www.', ' www.']) assert.ok(!markdown.includes(raw), raw);
  assert.ok(markdown.includes('&#64;​team'));
  // Names with common punctuation stay readable in the source of the report
  readable.label = 'One Dark: Pro (C/C++) 2.0';
  assert.ok(maintainerReport(report, details).includes('\n## 1. One Dark: Pro (C/C++) 2.0 (dark)\n'));
  // An address would be a link in an issue
  readable.label = 'See https://example.com';
  const address = maintainerReport(report, details);
  assert.ok(address.includes('\n## 1. See https&#58;&#47;&#47;example&#46;com (dark)\n'));
  assert.doesNotMatch(address, /See https:/);
});

test('the example of the documentation is the review that the command gives', async () => {
  assert.equal(readFileSync(EXAMPLE, 'utf8'), await example(), 'run node scripts/example.ts');
});

test('the maintainer report is not part of the API, and the JSON report does not change', async () => {
  for (const name of ['maintainerReport', 'contrastOpportunities', 'describe']) assert.ok(!(name in api), name);
  const json = await run([ORACLE, '--json']);
  assert.equal((await run([ORACLE, '--json', '--profile', 'ci'])).out, json.out);
});
