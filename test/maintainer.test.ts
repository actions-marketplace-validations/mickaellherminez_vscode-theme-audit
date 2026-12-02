// The reporting profiles. --profile ci, the default, keeps the reports of 0.2.1: test/golden.test.ts compares them
// byte for byte with and without it. --profile maintainer writes the Markdown report of src/maintainer.ts from the
// same audit, with the same exit code, and refuses the formats that it does not write.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { DISTINCT_PAIRS } from '../src/audit.ts';
import * as api from '../src/index.ts';
import { HELP, main } from '../src/main.ts';
import { maintainerReport } from '../src/maintainer.ts';
import { auditInputsWithDetails, exitCode } from '../src/report.ts';
import type { Report } from '../src/report.ts';
import { EXTENSION, zip } from './zip.ts';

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

async function jsonReport(args: readonly string[]): Promise<Report> {
  const { out, err } = await run([...args, '--json']);
  assert.equal(err, '');
  return JSON.parse(out) as Report;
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
  assert.ok(report.out.startsWith('# Accessibility audit for theme maintainers\n'));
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

/** The number before a phrase of a line, or 0 when the line does not give it. */
function numberOf(line: string, phrase: RegExp): number {
  const match = new RegExp(`(\\d+) ${phrase.source}`).exec(line);
  return match ? Number(match[1]) : 0;
}

test('the counts of the maintainer report are those of the audit, in groups that add up', async () => {
  for (const args of [[ORACLE], [ORACLE, '--strict'], ['--config', EXCEPTIONS, ORACLE], ['--config', EXCEPTIONS, ORACLE, '--strict'], [`${FIXTURES}/extension`]]) {
    const report = await jsonReport(args);
    const markdown = (await run([...args, ...MAINTAINER])).out;
    const { strict } = report;
    for (const theme of report.themes) {
      const section = markdown.split(`\n### ${theme.label} (`)[1]?.split('\n### ')[0] ?? '';
      if (theme.error !== undefined) {
        assert.match(section, /\nNot audited: the theme cannot be read \(/);
        continue;
      }
      const { checks = [], distinctions = [], summary } = theme;
      assert.ok(summary);
      // Counted again from the checks of the JSON report, without the code of the reports
      const style = (minimum: number | string) => typeof minimum !== 'number';
      const counted = { reach: 0, stylesThere: 0, under: 0, stylesMissing: 0, notSet: 0, ignored: 0, information: 0, notResolved: 0 };
      for (const check of checks) {
        if (check.status === 'pass') counted[style(check.minimum) ? 'stylesThere' : 'reach']++;
        else if (check.information === true) counted.information++;
        else if (check.status === 'missing' && !strict) counted.notResolved++;
        else if (check.ignored !== undefined) counted.ignored++;
        else if (check.status === 'missing') counted.notSet++;
        else counted[style(check.minimum) ? 'stylesMissing' : 'under']++;
      }
      assert.equal(Object.values(counted).reduce((a, b) => a + b, 0), checks.length);
      assert.equal(counted.under + counted.stylesMissing + counted.notSet, summary.failed);
      assert.equal(counted.information, summary.information);
      const checkLine = section.split('\n').find((line) => line.startsWith('- Checks: ')) ?? '';
      assert.deepEqual({
        total: Number(/^- Checks: (\d+)\./.exec(checkLine)?.[1]),
        reach: numberOf(checkLine, /reach(?:es)? (?:their|its) minimum/),
        stylesThere: numberOf(checkLine, /ha(?:s|ve) (?:their|its) style of WCAG 1\.4\.1/),
        under: numberOf(checkLine, /(?:is|are) under (?:their|its) minimum/),
        stylesMissing: numberOf(checkLine, /lacks? (?:their|its) style of WCAG 1\.4\.1/),
        notSet: numberOf(checkLine, /uses? a color that the theme does not set/),
        ignored: numberOf(checkLine, /(?:is|are) ignored by the configuration/),
        information: numberOf(checkLine, /styles? of WCAG 1\.4\.1 missing/),
        notResolved: numberOf(checkLine, /colors? not resolved within the scope of the audit/),
      }, { total: checks.length, ...counted }, `${args.join(' ')}: ${theme.label}`);
      // The pairs, counted again from the pair–vision results
      const measured = new Set<string>();
      const confused = new Set<string>();
      const ignoredPairs = new Set<string>();
      let under = 0;
      let ignored = 0;
      for (const result of distinctions) {
        const key = result.pair.join('/');
        measured.add(key);
        if (result.status !== 'fail') continue;
        if (result.ignored === undefined) {
          under++;
          confused.add(key);
        } else {
          ignored++;
          ignoredPairs.add(key);
        }
      }
      for (const key of confused) ignoredPairs.delete(key);
      assert.equal(under, summary.confused);
      const pairLine = section.split('\n').find((line) => line.startsWith('- Pairs of colors to tell apart: ')) ?? '';
      const resultLine = section.split('\n').find((line) => line.startsWith('- Pair–vision results: ')) ?? '';
      assert.deepEqual({
        pairs: Number(/^- Pairs of colors to tell apart: (\d+)\./.exec(pairLine)?.[1]),
        distinct: numberOf(pairLine, /stays? distinct in every vision/),
        confused: numberOf(pairLine, /(?:is|are) under the minimum in at least one vision/),
        ignored: numberOf(pairLine, /(?:is|are) ignored by the configuration/),
        notMeasured: numberOf(pairLine, /(?:is|are) not measured because a color is missing/),
        results: resultLine === '' ? 0 : Number(/^- Pair–vision results: (\d+)\./.exec(resultLine)?.[1]),
        reach: numberOf(resultLine, /reach(?:es)? CIEDE2000/),
        under: numberOf(resultLine, /(?:is|are) under it/),
        ignoredResults: numberOf(resultLine, /(?:is|are) ignored by the configuration/),
      }, {
        pairs: DISTINCT_PAIRS.length, distinct: measured.size - confused.size - ignoredPairs.size, confused: confused.size, ignored: ignoredPairs.size,
        notMeasured: DISTINCT_PAIRS.length - measured.size, results: distinctions.length, reach: distinctions.length - under - ignored, under, ignoredResults: ignored,
      }, `${args.join(' ')}: ${theme.label}`);
    }
    const { themes, themesWithFailures, failures, unreadable } = report.summary;
    const status = ['PASS', 'FAIL', 'ERROR'][exitCode(report)] ?? '';
    assert.ok(markdown.includes(`\n**${status}**, exit code ${String(exitCode(report))}, as with the ci profile: ${String(themes)} theme${themes === 1 ? '' : 's'}, ${String(themesWithFailures)} with failures, ${String(failures)} failure`), args.join(' '));
    assert.ok(markdown.includes(`, ${String(unreadable)} unreadable.\n`));
  }
});

test('the context gives the mode, the configuration, and the configured minimums next to the reference ones', async () => {
  const general = (await run([ORACLE, ...MAINTAINER])).out;
  assert.match(general, /\n- Mode: general\.\n/);
  assert.match(general, /\n- Configuration: none\.\n/);
  assert.doesNotMatch(general, /Configured minimums/);
  const strict = (await run([`${FIXTURES}/variety`, '--strict', ...MAINTAINER])).out;
  assert.match(strict, /\n- Mode: strict, the rules of 365 Day & Night: /);
  assert.match(strict, /\n### Variety between the themes of test&#47;data&#47;golden&#47;fixtures&#47;variety \(dark, vs&#45;dark\)\n\n- 2 themes compared: 0 variety failures, /);
  assert.match(strict, /\n\*\*PASS\*\*, exit code 0, /);
  assert.match((await run([ORACLE, '--strict', ...MAINTAINER])).out, /\n- Achromatopsia, for information: no syntax pair measured\.\n/);
  const configured = (await run([`--config=${PRECISION}`, ORACLE, ...MAINTAINER])).out;
  assert.match(configured, /\n- Configured minimums, used instead of the reference ones: test&#47;data&#47;golden&#47;fixtures&#47;precision&#46;json: text 4\.32 instead of 4\.5 \(lowered\), CIEDE2000 7\.37 instead of 7 \(raised\)\.\n/);
  assert.match(configured, /\n### Warnings\n\n- test&#47;data&#47;golden&#47;fixtures&#47;precision&#46;json&#58; the configuration lowers the minimum for text &#40;WCAG 2&#46;2 AA&#41; from 4&#46;5 to 4&#46;32\n/);
  assert.match(configured, /\n- Reference minimums: text 4\.5:1 \(WCAG 2\.2, 1\.4\.3, level AA\); enhanced text 7:1 \(WCAG 2\.2, 1\.4\.6, level AAA\), a choice of this project/);
});

test('the context says which minimums come from this project, and the checks agree with it', async () => {
  const markdown = (await run([ORACLE, ...MAINTAINER])).out;
  assert.match(markdown, /\n- The other minimums are rules of this project too, not of WCAG, such as those that make sure that a selection or the current line shows \(1\.2 to 3\), and the 3:1 of the syntax colors on a selection\.\n/);
  const checks = (await jsonReport([ORACLE])).themes.flatMap((theme) => theme.checks ?? []);
  const others = checks.filter((check) => typeof check.minimum === 'number' && ![4.5, 7, 3].includes(check.minimum));
  assert.ok(others.length > 0);
  for (const check of others) {
    assert.ok(Number(check.minimum) >= 1.2 && Number(check.minimum) < 3, `${check.label}: ${String(check.minimum)}`);
    assert.match(check.label, /selection|selected|Occurrences/i);
  }
  const selected = checks.filter((check) => /^Token: .* selected$/.test(check.label));
  assert.ok(selected.length > 0 && selected.every((check) => check.minimum === 3 || check.minimum === 7));
});

test('the report names the extension of each theme and what was audited, with what is known of them only', async () => {
  const folder = (await run([ORACLE, ...MAINTAINER])).out;
  const rows = folder.split('\n').filter((line) => line.startsWith('| Oracle '));
  assert.equal(rows.length, 4);
  for (const row of rows) assert.equal(row.split(' | ')[3], 'vscode&#45;theme&#45;audit&#46;vscode&#45;theme&#45;audit&#45;oracle 0&#46;0&#46;0');
  assert.match(folder, /\n- Input: extension folder test&#47;data&#47;oracle&#45;extension\.\n/);
  assert.doesNotMatch(folder, /SHA-256/);
  const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-maintainer-'));
  try {
    const vsix = zip(EXTENSION);
    writeFileSync(join(temp, 'packaged.vsix'), vsix);
    writeFileSync(join(temp, 'alone.json'), JSON.stringify({ name: 'Alone', type: 'dark', colors: { 'editor.background': '#1E1E2E' } }));
    const { out } = await run(['packaged.vsix', 'alone.json', ...MAINTAINER], temp);
    const sha256 = createHash('sha256').update(vsix).digest('hex');
    assert.ok(out.includes(`\n- Input: packaged extension packaged&#46;vsix (SHA-256 of its .vsix file: ${sha256}).\n- Input: theme file alone&#46;json.\n`));
    assert.match(out, /\n\| Alone \| dark, vs&#45;dark \| alone&#46;json \| none \| none \|\n/);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('an unreadable theme and several inputs are reported as such', async () => {
  const unreadable = await run([`${FIXTURES}/extension`, ...MAINTAINER]);
  assert.equal(unreadable.code, 2);
  assert.match(unreadable.out, /\n### Golden Broken \(light, vs\)\n\nNot audited: the theme cannot be read \(VS Code cannot parse this JSON&#58; PropertyNameExpected at 5&#58;1/);
  assert.match(unreadable.out, /\n\*\*ERROR\*\*, exit code 2, as with the ci profile: 2 themes, 1 with failures, .*, 1 unreadable\.\n\n### Themes that cannot be read\n\n- Golden Broken: VS Code cannot parse this JSON&#58; /);
  const several = await run([`${ORACLE}/themes/hc-dark.json`, 'test/data/365/themes/365-01-hc-dark-theme.json', ...MAINTAINER]);
  assert.equal(several.out.split('\n').filter((line) => /^\| (Oracle High Contrast Dark|365 01&#45;January High Contrast) \|/.test(line)).length, 2);
  assert.equal(several.out.split('\n').filter((line) => line.startsWith('### ')).length, 2);
});

test('the text of themes, warnings, errors and configurations stays inert in Markdown', async () => {
  const { report, details } = await auditInputsWithDetails([`${FIXTURES}/extension`], { version: 'test', cwd: ROOT });
  const [readable, broken] = report.themes;
  const [input] = details.inputs;
  const [known] = details.themes;
  assert.ok(readable && broken && input && known);
  input.name = '<i>input</i> @input';
  known.extension = { publisher: '@publisher', name: '<u>name</u> | cell', version: '[1](https://example.com)' };
  readable.label = '@team <img src=x> [link](https://example.com) `code` | cell';
  readable.config = '<b>config</b>.json';
  readable.warnings.push('@someone **bold**');
  broken.error = '<script>alert(1)</script>';
  const markdown = maintainerReport(report, details);
  for (const raw of ['@team', '<img', '](', '`code`', '| cell', '<b>', '@someone', '**bold**', '<script>', '<i>', '@input', '@publisher', '<u>']) assert.ok(!markdown.includes(raw), raw);
  assert.ok(markdown.includes('&#64;​team'));
});

test('the maintainer report is not part of the API, and the JSON report does not change', async () => {
  assert.ok(!('maintainerReport' in api));
  const json = await run([ORACLE, '--json']);
  assert.equal((await run([ORACLE, '--json', '--profile', 'ci'])).out, json.out);
});
