// The part of the maintainer report about one theme (src/observations.ts): complete, each result at one place; exact,
// against the report and its details; and careful, with a common source only when the details prove it, no color
// suggested, and good results only when they were all measured.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { DISTINCT_PAIRS, auditWithDetails } from '../src/audit.ts';
import type { Check } from '../src/audit.ts';
import type { CheckDetails, KeySource, TracedColor } from '../src/details.ts';
import { maintainerReport } from '../src/maintainer.ts';
import { pairGroups, wouldFail } from '../src/presentation.ts';
import { owner } from '../src/provenance.ts';
import { auditInputsWithDetails } from '../src/report.ts';
import type { AuditPathOptions, DetailedReport, ThemeReport } from '../src/report.ts';
import { loadTheme } from '../src/theme.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ORACLE = 'test/data/oracle-extension/themes';
const FIXTURES = 'test/data/golden/fixtures';
const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-observations-'));
after(() => { rmSync(temp, { recursive: true, force: true }); });
let written = 0;

/** A review of one theme, and its parts. */
interface Review extends DetailedReport {
  theme: ThemeReport;
  text: string;
  part: (title: string) => string;
}

function review({ report, details }: DetailedReport): Review {
  const [theme] = report.themes;
  assert.ok(theme && report.themes.length === 1);
  const text = maintainerReport(report, details);
  return { report, details, theme, text, part: (title) => text.split(`\n## ${title}\n`)[1]?.split('\n## ')[0] ?? '' };
}

const audit = async (file: string, options: Partial<AuditPathOptions> = {}) => review(await auditInputsWithDetails([file], { version: 'test', cwd: ROOT, ...options }));

/** The review of a theme written in a file, without extension. An undefined color is not written. */
function observe(content: { colors?: Record<string, string | undefined>; [key: string]: unknown }, options: Partial<AuditPathOptions> = {}) {
  const file = join(temp, String(written++), 'theme.json');
  mkdirSync(join(file, '..'));
  writeFileSync(file, JSON.stringify({ name: 'T', type: 'dark', ...content, colors: { 'editor.background': '#1E1E2E', 'editor.foreground': '#CDD6F4', ...content.colors } }));
  return audit(file, options);
}

/** The cells of the rows of the tables of a part, without the headers. */
const rows = (part: string, columns: number) => part.split('\n').filter((line) => line.startsWith('| ') && !line.startsWith('| ---') && !/^\| (?:Check and|Pair and|Area|Vision|Kind)/.test(line))
  .map((line) => line.slice(2, -2).split(' | ')).filter((cells) => cells.length === columns);
/** The names written as code in a text. */
const names = (text = '') => [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? '');
const kind = (entry: Review, measure: CheckDetails['measure']) => (entry.theme.checks ?? []).filter((_, i) => entry.details.themes[0]?.audit?.checks[i]?.measure === measure);
/** A contrast for information, ignored or not: a text that VS Code dims, which is not with the ones below their minimum. */
const isDimmed = (check: Check) => check.status === 'fail' && check.value !== null && check.information === true;
const below = (check: Check) => check.status === 'fail' && check.value !== null && check.ignored === undefined && !isDimmed(check);
/** The contrasts of each area: their numbers for information have a column only when there are some. */
const byArea = (entry: Review) => [5, 6].flatMap((columns) => rows(entry.part('At a glance'), columns));

const CONFIG = `${FIXTURES}/exceptions.json`;
const CASES: [string, Partial<AuditPathOptions>][] = [
  ...['light', 'dark', 'hc-dark', 'hc-light'].flatMap((name): [string, Partial<AuditPathOptions>][] => [[`${ORACLE}/${name}.json`, {}], [`${ORACLE}/${name}.json`, { strict: true }], [`${ORACLE}/${name}.json`, { config: CONFIG }]]),
  [`${ORACLE}/dark.json`, { config: CONFIG, strict: true }], [`${ORACLE}/light.json`, { config: `${FIXTURES}/precision.json` }], [`${ORACLE}/dark.json`, { config: `${FIXTURES}/precision.json` }],
  [`${FIXTURES}/extension/themes/dark.json`, {}], [`${FIXTURES}/variety/themes/365-01-dark-theme.json`, {}], [`${FIXTURES}/variety/themes/365-01-dark-theme.json`, { strict: true }],
];

test('Where to start lists identical composed colors, text first, grouped by color, with transparent elements marked', async () => {
  for (const strict of [false, true]) {
    const entry = await observe({ colors: {
      'editor.background': '#101010', 'editor.foreground': '#101010',
      'badge.foreground': '#202020', 'badge.background': '#202020',
      'focusBorder': '#0000', 'notebook.focusedCellBorder': '#FFFFFF00', 'editorCursor.foreground': '#101010',
    } }, { strict });
    const start = entry.part('Where to start');
    const failing = kind(entry, 'contrast').filter(below);
    const same = failing.filter((check) => check.colors?.[0] === check.colors?.[1]);
    assert.ok(same.length > 3);
    assert.ok(start.includes(`${String(same.length)} of the ${String(failing.length)} contrast ratios below the applied minimum have two identical colors:`));
    const lines = start.split('\n').filter((line) => line.startsWith('- **'));
    assert.equal(lines.length, 2);
    assert.match(lines[0] ?? '', /^- \*\*Text:\*\* .*`Editor: text \/ background`/);
    assert.ok(lines[0]?.includes('`badge.foreground / badge.background`, shown in `#202020`'));
    assert.match(lines[1] ?? '', /^- \*\*Borders, icons and indicators:\*\* /);
    for (const label of ['Focus indicator', 'Notebook: border of the focused cell']) assert.ok(lines[1]?.includes(`\`${label}\` (fully transparent color)`), label);
    assert.ok(lines[1]?.includes('`Cursor`'));
    for (const line of lines) assert.equal(line.split('shown in `#101010`').length - 1, 1, 'one group per color within each kind');
    assert.deepEqual(names(lines.join('\n')).filter((name) => !name.startsWith('#')).sort(), same.map((check) => check.label).sort());
    assert.ok(entry.text.indexOf('## At a glance') < entry.text.indexOf('## Where to start'));
    assert.ok(entry.text.indexOf('## Where to start') < entry.text.indexOf('## What already works well'));
    assert.ok(start.includes('[before changing a color](#before-changing)'));
    assert.equal(entry.text.split('<a id="before-changing"></a>').length - 1, 1);
    assert.match(entry.part('Contrast opportunities'), /<a id="before-changing"><\/a>\n\n### Before changing a color/);
  }
});

test('Where to start says when no failed contrast has identical colors, with the applied minimum count', async () => {
  const entry = await observe({ colors: { 'editor.background': '#101010', 'editor.foreground': '#101011' } }, { strict: true });
  const failing = kind(entry, 'contrast').filter(below);
  assert.ok(failing.length > 0);
  assert.ok(failing.every((check) => check.colors?.[0] !== check.colors?.[1]));
  assert.equal(failing.find((check) => check.label === 'Editor: text / background')?.value?.toFixed(2), '1.00', 'a rounded ratio of 1.00 does not prove identical colors');
  assert.equal(entry.part('Where to start').trim(), `None of the ${String(failing.length)} contrast ratios below the applied minimum has two identical colors.\n\nFor the keys and rules that several results share, see [before changing a color](#before-changing).`);
});

test('Where to start keeps text with a project minimum of 3:1 in the text list', async () => {
  const entry = await observe({ colors: {
    'editor.background': '#101010', 'editor.selectionBackground': '#101010',
    'terminal.background': '#101010', 'terminal.ansiBrightBlack': '#101010',
    'sideBar.background': '#101010', 'gitDecoration.ignoredResourceForeground': '#101010',
  }, tokenColors: [{ scope: 'keyword', settings: { foreground: '#101010' } }] }, { strict: true });
  const text = entry.part('Where to start').split('\n').find((line) => line.startsWith('- **Text:**')) ?? '';
  for (const label of ['Terminal ANSI BrightBlack', 'Token: keyword selected', 'gitDecoration.ignoredResourceForeground / sideBar.background']) {
    const check = kind(entry, 'contrast').find((check) => check.label === label);
    assert.ok(check?.minimum === 3 && check.colors?.[0] === check.colors?.[1], label);
    assert.ok(text.includes(`\`${label}\``), label);
  }
});

test('Where to start does not call an opaque or partly transparent identical color fully transparent', async () => {
  for (const foreground of ['#101010', '#10101001']) {
    const entry = await observe({ colors: { 'editor.background': '#101010', 'editor.foreground': foreground } }, { strict: true });
    assert.ok(entry.part('Where to start').includes('`Editor: text / background`'));
    assert.doesNotMatch(entry.part('Where to start'), /fully transparent color/);
  }
});

test('Where to start omits the link without shared sources, and ignores excluded failures', async () => {
  const content = { colors: { 'editor.background': '#101010', 'editor.foreground': '#101010' } };
  const entry = await observe(content, { strict: true });
  const labels = kind(entry, 'contrast').filter(below).map((check) => check.label);
  const config = join(temp, 'start-exceptions.json');
  writeFileSync(config, JSON.stringify({ ignore: labels.filter((label) => label !== 'Editor: text / background').map((check) => ({ check, reason: 'Synthetic single-result scenario' })) }));
  const single = await observe(content, { strict: true, config });
  assert.equal(single.part('Where to start').trim(), '1 of the 1 contrast ratio below the applied minimum has two identical colors: the text or the element cannot be seen against what the audit puts behind it.\n\n- **Text:** `Editor: text / background`, shown in `#101010`.');
  assert.doesNotMatch(single.text, /Before changing a color|before-changing/);
  writeFileSync(config, JSON.stringify({ ignore: labels.map((check) => ({ check, reason: 'Synthetic ignored-result scenario' })) }));
  const ignored = await observe(content, { strict: true, config });
  assert.ok((ignored.theme.summary?.failed ?? 0) > 0, 'strict presence failures remain');
  assert.doesNotMatch(ignored.text, /Where to start|before-changing/);
});

test('Where to start is absent with no failed contrast, including information below its reference', async () => {
  for (const strict of [false, true]) {
    const file = strict ? 'test/data/365/themes/365-01-hc-light-theme.json' : `${FIXTURES}/contrast-information.json`;
    const entry = await audit(file, { strict });
    assert.equal(kind(entry, 'contrast').filter(below).length, 0);
    if (!strict) assert.ok(kind(entry, 'contrast').some(isDimmed));
    assert.doesNotMatch(entry.text, /Where to start|before-changing/);
  }
});

test('the mixed group explains unchanged default forwarding in general mode only', async () => {
  for (const strict of [false, true]) {
    const entry = await observe({ colors: { 'editor.background': '#101010', 'editor.foreground': '#101011' } }, { strict });
    const part = entry.part('Contrast opportunities');
    assert.ok(part.includes('Both the theme and defaults contribute to these measures.'));
    assert.equal(part.includes('A default can pass a theme color through unchanged.'), !strict);
  }
});

test('each contrast ratio below its minimum is given once, with its own measure, minimum and colors', async () => {
  for (const [file, options] of CASES) {
    const entry = await audit(file, options);
    const failing = kind(entry, 'contrast').filter(below);
    const part = entry.part('Contrast opportunities');
    const lines = rows(part, 2);
    assert.deepEqual(lines.flatMap(([check = '']) => names(check.split('<br>')[0])).sort(), failing.map((check) => check.label).sort(), file);
    for (const [left = '', right = ''] of lines) {
      const [, value, minimum] = /\*\*(\d+\.\d+):1\*\*, minimum (\d+(?:\.\d+)?):1<br>/.exec(left) ?? [];
      const colors = right.split('<br>').map((line) => names(line)[0]);
      for (const label of names(left.split('<br>')[0])) {
        const check = failing.find((c) => c.label === label);
        assert.ok(check && Number(minimum) === check.minimum && Number(value) < Number(minimum), `${label}: ${left}`);
        assert.ok(Math.abs(Number(value) - (check.value ?? 0)) <= 0.005 + 1e-9, label);
        assert.deepEqual(colors, check.colors, label);
      }
    }
    // The groups add up, and none is under another title
    const groups = [...part.matchAll(/\n### [^\n]+ \((\d+)\)\n/g)].reduce((sum, match) => sum + Number(match[1]), 0);
    assert.equal(groups, failing.length);
  }
});

test('each pair below the minimum is given once, with each of its results by vision', async () => {
  for (const [file, options] of CASES) {
    const entry = await audit(file, options);
    const part = entry.part('Color distinction observations');
    const results = entry.theme.distinctions ?? [];
    const failing = new Set(results.filter((d) => d.status === 'fail' && d.ignored === undefined).map((d) => d.pair.join(' / ')));
    const table = rows(part, 5);
    const together = part.split('\n').filter((line) => line.startsWith('- **')).flatMap((line) => names(line.split(/for (?:this pair|these \d+ pairs): /)[1]));
    assert.deepEqual([...table.map(([pair]) => names(pair)[0] ?? ''), ...together].sort(), [...failing].sort(), file);
    for (const pair of together) {
      const same = results.filter((d) => d.pair.join(' / ') === pair);
      assert.ok(same.length === 4 && same.every((d) => d.deltaE2000 === 0 && d.ignored === undefined), `${pair} is not 0 in every vision`);
    }
    for (const [pair, ...cells] of table) {
      cells.forEach((cell, i) => {
        const result = results.find((d) => d.pair.join(' / ') === names(pair)[0] && d.view === ['normal', 'protan', 'deutan', 'tritan'][i]);
        assert.ok(result);
        assert.ok(Math.abs(Number(/\d+\.\d+/.exec(cell)?.[0]) - result.deltaE2000) <= 0.05 + 1e-9, cell);
        assert.equal(cell.startsWith('**'), result.status === 'fail');
        assert.equal(cell.includes('(ignored)'), result.status === 'fail' && result.ignored !== undefined);
        assert.ok(result.model === null ? !cell.includes('<br>') : cell.includes(`<br>${result.model}`));
      });
    }
    // The table by vision has every result
    const visions = rows(part, 6);
    assert.equal(visions.length, results.length > 0 ? 4 : 0);
    assert.equal(visions.reduce((sum, cells) => sum + Number(cells[2]), 0), results.length);
    assert.equal(visions.reduce((sum, cells) => sum + Number(cells[4]), 0), entry.theme.summary?.confused);
    for (const cells of visions) assert.equal(Number(cells[3]) + Number(cells[4]) + Number(cells[5]), Number(cells[2]));
  }
});

test('the counts of the first part are those of the results, each kind apart, in groups that add up', async () => {
  for (const [file, options] of CASES) {
    const entry = await audit(file, options);
    const { report, theme } = entry;
    const counts = new Map(rows(entry.part('At a glance'), 3).map(([name = '', total = '', parts = '']) => [name, { total: Number(total), parts: parts.split('<br>').map((part) => Number(/^\d+/.exec(part)?.[0] ?? 0)) }]));
    for (const [name, { total, parts }] of counts) assert.equal(parts.reduce((a, b) => a + b, 0), total, `${file}: ${name}`);
    const get = (start: string) => [...counts].find(([name]) => name.startsWith(start))?.[1];
    const total = ['Contrast ratios', 'Color differences', 'Styles', 'Required keys'].reduce((sum, name) => sum + (get(name)?.total ?? 0), 0);
    assert.equal(total, theme.checks?.length, file);
    const contrasts = kind(entry, 'contrast');
    assert.deepEqual(get('Contrast ratios')?.parts.slice(0, 2), [contrasts.filter((c) => c.status === 'pass').length, contrasts.filter(below).length]);
    assert.equal(get('Styles')?.parts[0], kind(entry, 'style').filter((c) => c.status === 'pass').length);
    assert.equal(get('Color pairs')?.total, DISTINCT_PAIRS.length);
    assert.equal(get('Pair × vision')?.parts[1] ?? 0, theme.summary?.confused);
    // What the engine counts as failed is in these groups, and nowhere else
    const failed = contrasts.filter(below).length + kind(entry, 'difference').filter(below).length
      + (theme.checks ?? []).filter((c) => c.ignored === undefined && c.value === null && wouldFail(c, report.strict)).length;
    assert.equal(failed, theme.summary?.failed, file);
    const areas = byArea(entry).map((cells) => cells.slice(1).map(Number));
    const dimmed = contrasts.filter(isDimmed).length;
    assert.ok(areas.every((cells) => cells.length === (dimmed > 0 ? 5 : 4)), file);
    assert.equal(/<br>(\d+) below it, for information: VS Code dims this text/.exec(entry.part('At a glance'))?.[1], dimmed > 0 ? String(dimmed) : undefined);
    for (const [column, expected] of [[0, contrasts.filter((c) => c.status === 'pass').length], [1, contrasts.filter(below).length], ...(dimmed > 0 ? [[3, dimmed] as const] : [])] as const) {
      assert.equal(areas.reduce((sum, cells) => sum + (cells[column] ?? 0), 0), expected);
    }
    assert.equal(areas.flat().reduce((a, b) => a + b, 0), contrasts.length);
  }
});

test('what works well is measured, complete, and reaches its minimum', async () => {
  for (const [file, options] of CASES) {
    const entry = await audit(file, options);
    const part = entry.part('What already works well');
    for (const [, value, minimum] of part.matchAll(/(\d+\.\d+):1, for a minimum of (\d+(?:\.\d+)?):1/g)) assert.ok(Number(value) >= Number(minimum), part);
    // An area is complete only when each of its ratios reaches the minimum: none is below, ignored or without a color
    const complete = byArea(entry).filter((cells) => cells.slice(2).every((cell) => cell === '0')).map(([name]) => name);
    assert.deepEqual(/reaches its minimum in ([^\n]+)\.\n/.exec(part)?.[1]?.split(/, | and /) ?? [], complete, file);
  }
  // A main measure that does not reach its minimum is not there, nor a group with a pair below it, even ignored
  const dim = await observe({ colors: { 'editor.foreground': '#585B70', 'testing.iconPassed': '#A6E3A1', 'testing.iconFailed': '#A6E0A1' } });
  assert.doesNotMatch(dim.part('What already works well'), /Editor text|Syntax colors on|Passed and failed tests/);
  const ignore = join(temp, 'ignore.json');
  writeFileSync(ignore, JSON.stringify({ ignore: [{ pair: ['test passed', 'test failed'], reason: 'r' }, { check: 'Editor: text / background', reason: 'r' }] }));
  const ignored = await observe({ colors: { 'editor.foreground': '#585B70', 'testing.iconPassed': '#A6E3A1', 'testing.iconFailed': '#A6E0A1' } }, { config: ignore });
  assert.doesNotMatch(ignored.part('What already works well'), /Editor text|Passed and failed tests/);
  // The line numbers are a main measure in both modes: on the gutter in general mode, with or without a color of its own,
  // even transparent, and on the editor in strict mode
  const numbers = { 'editorLineNumber.foreground': '#9399B2' };
  const line = (entry: Review) => /^- \*\*Line numbers:\*\* [^(]*/m.exec(entry.part('What already works well'))?.[0];
  for (const [colors, strict, ratio] of [
    [numbers, false, '5.81'], [numbers, true, '5.81'], [{ ...numbers, 'editorGutter.background': '#11111B' }, false, '6.64'],
    [{ ...numbers, 'editorGutter.background': '#11111B' }, true, '5.81'], [{ ...numbers, 'editorGutter.background': '#11111B80' }, false, '6.28'],
  ] as const) assert.equal(line(await observe({ colors }, { strict })), `- **Line numbers:** ${ratio}:1, for a minimum of 4.5:1 `, JSON.stringify([colors, strict]));
  assert.equal(line(await observe({ colors: { ...numbers, 'editorGutter.background': '#6C7086' } })), undefined, 'below its minimum on the gutter');
  // Strict mode measures few colors of this theme: the pairs that have none are not said to be distinct
  const strict = await audit(`${ORACLE}/dark.json`, { strict: true });
  assert.doesNotMatch(strict.part('What already works well'), /pairs|difference/);
  assert.match(strict.part('Color distinction observations'), /\n37 pairs could not be measured, because one of the two colors is missing\. Nothing is known about them\.\n/);
  const bare = await observe({ colors: { 'editor.background': '#1E1E2E', 'editor.foreground': '#1F1F2F' } }, { strict: true });
  assert.match(bare.part('What already works well'), /There are none here/);
});

/** The parts of the contrast opportunities, by the source of their colors, and the checks of one of them. */
function groups(entry: Review) {
  const part = entry.part('Contrast opportunities');
  const group = (title: string) => part.split(`\n### ${title} (`)[1]?.split('\n### ')[0] ?? '';
  return { group, labels: (title: string) => rows(group(title), 2).flatMap(([check = '']) => names(check.split('<br>')[0])) };
}
const THEME = 'Theme-defined colors';
const MIXED = 'Theme colors combined with defaults';
const DEFAULTS = 'Default-provided colors';

test('each ratio is in the group of what its two colors come from, with a step that fits', async () => {
  const colors = { 'editorLineNumber.foreground': '#585B70', 'activityBarBadge.background': '#89DCEB', 'sideBar.background': '#181825' };
  const entry = await observe({ colors: { ...colors, 'editorGutter.background': '#1E1E2E' } });
  const { group, labels } = groups(entry);
  assert.ok(labels(THEME).includes('Line numbers'));
  assert.ok(groups(await observe({ colors })).labels(MIXED).includes('Line numbers'), 'the default of the gutter reads the background of the editor');
  assert.ok(labels(MIXED).includes('activityBarBadge.foreground / activityBarBadge.background'));
  assert.ok(labels(MIXED).includes('Agent sessions: badges'), 'its default reads a color of the theme');
  assert.ok(labels(DEFAULTS).includes('input.placeholderForeground / input.background'));
  for (const title of [THEME, MIXED, DEFAULTS]) assert.equal(group(title).split('**Suggested next step:**').length, 2, title);
});

test('the results of the color of the standard output say so, in both modes, and no other result does', async () => {
  const note = 'The standard output of a debugged program has this color too.';
  // The text of the errors has the same color, from another key
  const colors = { 'panel.background': '#1E1E2E', 'terminal.background': '#1E1E2E', 'selection.background': '#45475A', 'debugConsole.infoForeground': '#585B70', 'debugConsole.errorForeground': '#585B70' };
  for (const strict of [false, true]) {
    const entry = await observe({ colors }, { strict });
    const cells = new Map(rows(entry.part('Contrast opportunities'), 2).map(([check = '']) => [names(check.split('<br>')[0]).join(), check]));
    for (const name of ['infoForeground', 'infoForeground selected']) assert.match(cells.get(`Debug console: ${name}`) ?? '', /:1\*\*, minimum 4\.5:1<br>WCAG 1\.4\.3<br>The standard output of a debugged program has this color too\.$/);
    assert.match(cells.get('Debug console: errorForeground') ?? '', /<br>WCAG 1\.4\.3$/);
    assert.equal(entry.text.split(note).length - 1, 2);
    // Only the results below their minimum have a line
    assert.ok(!(await observe({ colors: { ...colors, 'debugConsole.infoForeground': '#CDD6F4' } }, { strict })).text.includes(note));
  }
});

test('a measure is given to the defaults alone only when no color of the theme has a part in it', async () => {
  // The theme sets only the background of the editor: transparent defaults, text or background, are composed over it
  const composed = groups(await observe({ colors: { 'editor.background': '#5A2A6E', 'editor.foreground': undefined } }));
  for (const label of ['titleBar.inactiveForeground / titleBar.inactiveBackground', 'Merge: text / mergeEditor.change.background', 'Find: text / other matches']) {
    assert.ok(composed.labels(MIXED).includes(label) && !composed.labels(DEFAULTS).includes(label), label);
  }
  assert.ok(composed.labels(DEFAULTS).includes('input.placeholderForeground / input.background'), 'a transparent default over a default');
  assert.ok(!composed.group(DEFAULTS).includes('#5A2A6E'));
  for (const [file, options] of CASES) {
    const entry = await audit(file, options);
    const checks = entry.theme.checks ?? [];
    const details = entry.details.themes[0]?.audit?.checks ?? [];
    for (const label of groups(entry).labels(DEFAULTS)) {
      const sources = JSON.stringify(details[checks.findIndex((check) => check.label === label)]);
      assert.doesNotMatch(sources, /"origin":"theme"|"kind":"(?:token|semantic)"/, `${file}: ${label}`);
    }
    for (const label of groups(entry).labels(THEME)) {
      const sources = JSON.stringify(details[checks.findIndex((check) => check.label === label)]);
      assert.doesNotMatch(sources, /"origin":"(?:default|derived|none)"|"kind":"(?:fallback|terminal)"/, `${file}: ${label}`);
    }
  }
  const key = (name: string, origin: KeySource['origin'], reads?: TracedColor[]): TracedColor => ({ color: '#123456', source: { kind: 'key', key: name, origin, ...(reads ? { reads } : {}) } });
  const [theme, preset] = [key('a', 'theme'), key('b', 'default')];
  const color = '#123456';
  const on = (kind: 'composed' | 'terminal' | 'dimmed', top: TracedColor, under: TracedColor): TracedColor => (
    { color, source: kind === 'composed' ? { kind, color: top, on: under } : kind === 'dimmed' ? { kind, color: top, on: under, percent: 60 } : { kind, color: top, on: under, minimum: 4.5 } }
  );
  const rule: TracedColor = { color, source: { kind: 'token', scope: 's', rule: { index: 0, selector: 's' } } };
  const cases: [string, TracedColor, ReturnType<typeof owner>][] = [
    ['a key of the theme', theme, 'theme'], ['a default', preset, 'default'], ['a rule', rule, 'theme'], ['a default of the extension', { color, source: { kind: 'key', key: 'c', origin: 'default', contributed: true } }, 'default'],
    ['a default that reads two keys, one of the theme', key('d', 'derived', [preset, theme]), 'mixed'], ['a default that reads two defaults', key('d', 'derived', [preset, preset]), 'default'],
    ['a default through another one', key('d', 'derived', [key('e', 'derived', [theme])]), 'mixed'],
    ['a transparent default over the theme', on('composed', preset, theme), 'mixed'], ['a transparent color of the theme over a default', on('composed', theme, preset), 'mixed'],
    ['both of the theme', on('composed', theme, rule), 'theme'], ['both defaults', on('composed', preset, preset), 'default'],
    ['a color of the theme that the terminal adjusts', on('terminal', theme, theme), 'mixed'], ['a default that it adjusts over the theme', on('terminal', preset, theme), 'mixed'], ['a default over a default', on('terminal', preset, preset), 'default'],
    ['two colors of the theme that VS Code mixes', on('dimmed', theme, theme), 'theme'], ['a default that it mixes with the theme', on('dimmed', preset, theme), 'mixed'], ['two defaults that it mixes', on('dimmed', preset, preset), 'default'],
    ['a scope without rule', { color, source: { kind: 'fallback', by: 'vscode', missing: { color: undefined, source: { kind: 'token', scope: 's' } }, used: theme } }, 'mixed'],
  ];
  for (const [name, traced, expected] of cases) assert.equal(owner(traced), expected, name);
});

test('the next step names a key of colors, or a rule, only where one gives the color', async () => {
  const step = (text: string) => text.split('**Suggested next step:** ')[1]?.split('\n')[0] ?? '';
  // Syntax only: the colors below the minimum come from rules, on a background of the theme
  const rules = groups(await observe({ tokenColors: [{ scope: 'comment', settings: { foreground: '#45475A' } }], semanticHighlighting: true, semanticTokenColors: { parameter: '#45475A' } }));
  assert.ok(rules.labels(THEME).includes('Token: comment') && rules.labels(THEME).includes('Semantic: parameter'));
  assert.match(step(rules.group(THEME)), / These colors are set in `colors`, `tokenColors` and `semanticTokenColors`\.$|These colors are set in `tokenColors`, `colors` and `semanticTokenColors`\.$/);
  const keys = groups(await observe({ colors: { 'editorLineNumber.foreground': '#585B70', 'editorGutter.background': '#1E1E2E' } }));
  assert.match(step(keys.group(THEME)), / These colors are set in `colors`\.$/);
  // A scope without rule takes a rule, not a key of colors
  const plain = await observe({ colors: { 'editor.foreground': '#585B70', 'editor.selectionBackground': '#313244' } });
  const tokens = { ...plain, report: { ...plain.report, themes: [{ ...plain.theme, checks: (plain.theme.checks ?? []).filter((check) => check.label === 'Token: comment') }] } };
  const index = (plain.theme.checks ?? []).findIndex((check) => check.label === 'Token: comment');
  const [known] = plain.details.themes;
  const detail = known?.audit?.checks[index];
  assert.ok(known?.audit && detail);
  const only = review({ report: tokens.report, details: { ...plain.details, themes: [{ ...known, audit: { ...known.audit, checks: [detail] } }] } });
  assert.equal(step(groups(only).group(MIXED)), 'check whether the text color suits the scopes that no rule colors. A rule of `tokenColors` would give such a scope its own color.');
});

test('a text that VS Code dims: its percentage, and apart from the ratios below their minimum when it is for information', async () => {
  const content = (type: string, background: string, text: string) => ({
    type, colors: { 'editor.background': background, 'editor.foreground': text, 'foreground': text, 'titleBar.activeBackground': background, 'commandCenter.foreground': text },
  });
  const [tabs, center] = ['foreground (dimmed) / editorGroupHeader.connectedTabsBackground', 'Command center: text'];
  const line = (entry: Review) => /^- \*\*Texts that VS Code dims below the minimum .*$/m.exec(entry.part('Additional observations'))?.[0];
  const meaning = /\n- \*\*Drawn by VS Code at a percentage:\*\* VS Code itself makes this text partly transparent, whatever the theme\./;
  const end = 'VS Code draws these texts partly transparent: at 50%, no color reaches 7:1, and at 60%, no dark text does. This is information only.';
  const tab = (shown: string, ratio: string, text: string, background: string) => (
    `\`${tabs}\` ${ratio}:1, minimum 7:1 (\`${shown}\` \`foreground\` (set by the theme), \`${text}\` drawn by VS Code at 50% over \`${background}\` (\`editorGroupHeader.connectedTabsBackground\`))`
  );
  // Light high contrast: both are for information
  const light = await observe(content('hcLight', '#FFFFFF', '#000000'));
  assert.equal(line(light), `- **Texts that VS Code dims below the minimum (2):** ${tab('#808080', '3.95', '#000000', '#FFFFFF')}; \`${center}\` 5.74:1, minimum 7:1 (\`#666666\` \`commandCenter.foreground\` (set by the theme), \`#000000\` drawn by VS Code at 60% over \`#FFFFFF\` (\`titleBar.activeBackground\`)). ${end}`);
  for (const label of [tabs, center]) assert.ok(!light.part('Contrast opportunities').includes(label), label);
  assert.match(light.part('At a glance'), /<br>2 below it, for information: VS Code dims this text/);
  assert.match(light.part('At a glance'), /\n\| Interface \| \d+ \| \d+ \| 0 \| 2 \| \d+ \|\n/);
  // Dark high contrast: the Command Center is below its minimum like any other text, and says why
  const dark = await observe(content('hcDark', '#0A0C10', '#F0F3F6'));
  assert.ok(line(dark)?.startsWith(`- **Texts that VS Code dims below the minimum (1):** \`${tabs}\``));
  const cells = rows(dark.part('Contrast opportunities'), 2).find(([check = '']) => check.includes(center)) ?? [];
  assert.ok(cells[0]?.includes('**6.67:1**, minimum 7:1<br>'), cells[0]);
  assert.ok(cells[1]?.startsWith('`#94979A` `commandCenter.foreground` (set by the theme), `#F0F3F6` drawn by VS Code at 60% over `#0A0C10` (`titleBar.activeBackground`)<br>'), cells[1]);
  assert.match(dark.part('Contrast opportunities') + dark.text, meaning);
  // A theme that reaches every minimum there has no such line, and no column
  const plain = await observe(content('dark', '#1E1E2E', '#FFFFFF'));
  assert.equal(line(plain), undefined);
  assert.doesNotMatch(plain.text, /for information: VS Code dims|Below, for information/);
  // An exception for it changes nothing: it does not count as a failure
  const config = join(temp, 'dimmed.json');
  writeFileSync(config, JSON.stringify({ ignore: [{ check: center, reason: 'Known.' }] }));
  const ignored = await observe(content('hcLight', '#FFFFFF', '#000000'), { config });
  assert.equal(line(ignored), line(light));
  assert.doesNotMatch(ignored.part('Additional observations'), /Ignored by the configuration/);
  // Strict mode measures the colors of the theme, and dims nothing
  assert.doesNotMatch((await observe(content('hcLight', '#FFFFFF', '#000000'), { strict: true })).text, /dims|drawn by VS Code/);
});

test('what was measured does not depend on the status nor on the exceptions', async () => {
  const config = join(temp, 'not-measured.json');
  // In strict mode: one ignored check without a color, one ignored below its minimum, and one that reaches it
  writeFileSync(config, JSON.stringify({ ignore: [{ check: 'Cursor', reason: 'No color.' }, { check: 'Line numbers', reason: 'Dim.' }, { check: 'Editor: text / background', reason: 'Not needed.' }] }));
  const entry = await observe({ colors: { 'editorLineNumber.foreground': '#585B70' } }, { strict: true, config });
  const contrasts = kind(entry, 'contrast');
  const of = (label: string) => contrasts.find((check) => check.label === label);
  assert.deepEqual(['Cursor', 'Line numbers', 'Editor: text / background'].map((label) => [of(label)?.status, of(label)?.value === null, of(label)?.ignored !== undefined]), [['missing', true, true], ['fail', false, true], ['pass', false, true]]);
  const measured = contrasts.filter((check) => check.value !== null).length;
  const [, , parts = ''] = rows(entry.part('At a glance'), 3).find(([name]) => name === 'Contrast ratios') ?? [];
  const reached = contrasts.filter((check) => check.status === 'pass').length;
  assert.deepEqual(parts.split('<br>'), [
    `${String(reached)} at or above the applied minimum`, `${String(measured - reached - 1)} below it`, '1 below it, ignored by the configuration',
    `${String(contrasts.length - measured - 1)} not measured: the theme does not set a color`, '1 not measured, and ignored by the configuration',
  ]);
  assert.match(entry.part('Contrast opportunities'), new RegExp(`^\\n\\d+ of the ${String(measured)} measured contrast ratios|^\\nNone of the ${String(measured)} measured contrast ratios`));
  assert.match(entry.part('Additional observations'), /\n {2}- `Line numbers` \(2\.\d+, minimum 4\.5\): Dim\.\n {2}- `Cursor`: No color\.(?:\n|$)/);
  // The exception of a check that reaches its minimum changes nothing: it is not in the list, and still works well
  assert.ok(!entry.part('Additional observations').includes('Not needed.'));
  assert.ok(entry.part('What already works well').includes('- **Editor text:** 11.34:1'));
  for (const [file, options] of CASES) {
    const other = await audit(file, options);
    const numbers = kind(other, 'contrast').filter((check) => check.value !== null).length;
    const text = other.part('Contrast opportunities');
    assert.ok(numbers === 0 ? text.includes('No contrast ratio was measured') : text.includes(` of the ${String(numbers)} measured contrast ratio`), file);
  }
});

test('checks share a line only when they are the same measure, before any rounding', async () => {
  const { report, details } = await auditInputsWithDetails([`${ORACLE}/hc-light.json`], { version: 'test', cwd: ROOT });
  const [theme] = report.themes;
  const known = details.themes[0]?.audit;
  assert.ok(theme?.checks && known);
  const line = (label: string) => rows(review({ report, details }).part('Contrast opportunities'), 2).map(([check = '']) => names(check.split('<br>')[0])).find((labels) => labels.includes(label));
  const index = (label: string) => theme.checks?.findIndex((check) => check.label === label) ?? -1;
  assert.equal(line('Token: comment selected')?.length, 14);
  // A measure that differs after the decimals shown, another rule with the same value, and another file with the same name
  const comment = theme.checks[index('Token: comment selected')];
  assert.ok(comment?.value);
  comment.value += 1e-9;
  assert.deepEqual(line('Token: comment selected'), ['Token: comment selected']);
  const keyword = known.checks[index('Token: keyword selected')];
  assert.ok(keyword);
  keyword.minimum = { ...keyword.minimum, reason: 'another reason' };
  assert.deepEqual(line('Token: keyword selected'), ['Token: keyword selected']);
  const string = known.checks[index('Token: string selected')];
  assert.ok(string && 'colors' in string && string.colors[0].source.kind === 'key');
  string.colors = [{ ...string.colors[0], source: { ...string.colors[0].source, file: 1 } }, string.colors[1]];
  assert.deepEqual(line('Token: string selected'), ['Token: string selected']);
  assert.equal(line('Token: number selected')?.length, 11);
});

test('a key that several measures use can change each of them', async () => {
  let tried = 0;
  for (const name of ['light', 'dark', 'hc-dark', 'hc-light']) {
    const file = join(ROOT, ORACLE, `${name}.json`);
    const entry = await audit(file);
    const failing = kind(entry, 'contrast').filter(below);
    for (const line of entry.part('Contrast opportunities').split('\n').filter((l) => /^- `[^`]+` \(.*\): (?:text or element|background) in \d/.test(l))) {
      const key = names(line)[0] ?? '';
      const [top, under] = [/text or element in (\d+)/, /background in (\d+)/].map((role) => Number(role.exec(line)?.[1] ?? 0));
      const before = loadTheme(file);
      const changed = auditWithDetails({ ...before, colors: { ...before.colors, [key]: '#12B8A6' } }, entry.theme.uiTheme).audit;
      const moved = (i: 0 | 1) => failing.filter((check) => changed.checks.find((c) => c.label === check.label)?.colors?.[i] !== check.colors?.[i]).length;
      assert.ok((top ?? 0) + (under ?? 0) > 1 && moved(0) >= (top ?? 0) && moved(1) >= (under ?? 0), `${name}: ${line} It acts on ${String(moved(0))} and ${String(moved(1))}`);
      tried++;
    }
  }
  assert.ok(tried > 20, String(tried));
});

test('the same two colors from other sources are said to have nothing in common for sure', async () => {
  const entry = await observe({ colors: { 'statusBar.background': '#181825', 'statusBar.foreground': '#585B70', 'titleBar.activeBackground': '#181825', 'titleBar.activeForeground': '#585B70' } });
  const part = entry.part('Contrast opportunities');
  const line = part.split('\n').find((l) => l.startsWith('- `#585B70` on `#181825`: '));
  assert.ok(line && names(line).includes('statusBar.foreground / statusBar.background') && names(line).includes('titleBar.activeForeground / titleBar.activeBackground'));
  assert.match(part, /not all from the same sources, so a change for one may leave the others as they are:\n/);
  // Each has its own line, with its own keys
  for (const key of ['statusBar', 'titleBar']) assert.ok(rows(part, 2).some(([check, colors]) => check?.startsWith(`\`${key}.`) && names(colors).filter((name) => name.startsWith(key)).length === 2));
});

test('two categories have one source when one rule colors both, or none, and not because they have one color', async () => {
  const entry = await observe({
    tokenColors: [
      { name: 'Words', scope: 'keyword, entity.name.function', settings: { foreground: '#CBA6F7' } },
      { scope: 'string', settings: { foreground: '#A6E3A1' } }, { scope: 'constant.numeric', settings: { foreground: '#A6E3A1' } },
    ],
  });
  const part = entry.part('Color distinction observations');
  assert.match(part, /\n- \*\*keyword and function\*\* have the same color, `#CBA6F7`, for conditional keywords and function declarations in TypeScript: they share the rule `keyword` of `tokenColors`, “Words”\. Their difference is 0 in normal vision and in each simulation, for this pair: `keyword \/ function`\.\n/);
  // No rule colors any context of these categories (test/syntax.test.ts has one that colors some of them)
  assert.match(part, /\n- \*\*class, comment and variable\*\* have the same color, `#CDD6F4`, for class declarations, line comments and variable references in TypeScript: no rule colors them in any of the contexts measured, so VS Code uses the text color, `editor\.foreground` \(set by the theme\)\. .*, for these 3 pairs: /);
  const row = rows(part, 5).find(([pair]) => names(pair)[0] === 'string / number');
  // The contexts that give the difference, the same in every vision: the first ones, on a tie
  assert.equal(row?.[0], '`string / number`<br>`#A6E3A1` rule `string` of `tokenColors`<br>`#A6E3A1` rule `constant.numeric` of `tokenColors`<br>TypeScript: string literals / number literals');
  // An exception for one vision keeps the pair in the table, with its other results
  const config = join(temp, 'one-vision.json');
  writeFileSync(config, JSON.stringify({ ignore: [{ pair: ['keyword', 'function'], view: 'normal', reason: 'Known.' }] }));
  const partial = await observe({ tokenColors: [{ scope: 'keyword, entity.name.function', settings: { foreground: '#CBA6F7' } }] }, { config });
  const cells = rows(partial.part('Color distinction observations'), 5).find(([pair]) => names(pair)[0] === 'keyword / function');
  assert.deepEqual(cells?.slice(1, 3), ['**0.0** (ignored)', '**0.0**<br>Machado 2009']);
  // In general mode, it covers the pairs of contexts of each language
  assert.match(partial.part('Additional observations'), /\n {2}- `keyword \/ function` \(normal vision 0\.0; it covers 15 pairs of syntax contexts, 15 of them below the minimum in these visions: TypeScript: conditional keywords \/ function declarations; .*; Go: control keywords \/ function declarations\): Known\.(?:\n|$)/);
});

test('a test result shows the colors of each vision when the place measured changes', async () => {
  const { report, details } = await auditInputsWithDetails([`${ORACLE}/light.json`], { version: 'test', cwd: ROOT });
  const audited = details.themes[0]?.audit;
  const results = report.themes[0]?.distinctions ?? [];
  assert.ok(audited);
  const index = results.findIndex((d) => d.pair[0] === 'test passed' && d.view === 'tritan');
  const detail = audited.distinctions[index];
  const result = results[index];
  assert.ok(detail && result);
  result.status = 'fail';
  audited.distinctions[index] = { ...detail, colors: [{ color: '#123456', source: { kind: 'key', key: 'other.place', origin: 'default' } }, detail.colors[1]] };
  const row = rows(review({ report, details }).part('Color distinction observations'), 5).find(([pair]) => names(pair)[0] === 'test passed / test failed');
  assert.match(row?.[0] ?? '', /<br>In normal vision, protanopia and deuteranopia:<br>.*<br>In tritanopia:<br>`#123456` `other\.place` \(VS Code default\)<br>/);
});

test('each minimum says what it refers to, and a configured one what it replaces', async () => {
  const entry = await observe({ colors: { 'gitDecoration.ignoredResourceForeground': '#45475A', 'sideBar.background': '#181825', 'editorLineNumber.foreground': '#585B70', 'editorCursor.foreground': '#45475A' } });
  const line = (part: string, label: string) => rows(part, 2).find(([check = '']) => names(check.split('<br>')[0]).includes(label))?.[0];
  const part = entry.part('Contrast opportunities');
  assert.match(line(part, 'Line numbers') ?? '', /, minimum 4\.5:1<br>WCAG 1\.4\.3$/);
  assert.match(line(part, 'Cursor') ?? '', /, minimum 3:1<br>WCAG 1\.4\.11$/);
  assert.match(line(part, 'gitDecoration.ignoredResourceForeground / sideBar.background') ?? '', /, minimum 3:1<br>project rule$/);
  const understanding = entry.part('Understanding the findings');
  assert.match(understanding, /\n- \*\*3:\*\* WCAG 1\.4\.11 Non-text Contrast, level AA: indicator, border, icon or line\.\n/);
  assert.match(understanding, /\n- \*\*3:\*\* project rule: the name of a file that Git ignores, lower than for another text\. No written reason was found for this value\.\n/);
  // Adaptive precision, as in the other reports: 4.318 under 4.32
  const configured = await audit(`${ORACLE}/dark.json`, { config: `${FIXTURES}/precision.json` });
  assert.equal(line(configured.part('Contrast opportunities'), 'Line numbers'), '`Line numbers`<br>Editor: **4.318:1**, minimum 4.32:1<br>set by the configuration; the audit uses 4.5:1, WCAG 1.4.3');
  assert.match(configured.part('Color distinction observations'), /applies a minimum CIEDE2000 difference of 7\.37, set by the configuration instead of 7\. /);
  const contrast = await audit(`${ORACLE}/hc-light.json`);
  assert.match(line(contrast.part('Contrast opportunities'), 'Active line number') ?? '', /, minimum 7:1<br>WCAG 1\.4\.6, project choice$/);
  assert.match(contrast.part('Understanding the findings'), /\n- \*\*7:\*\* project choice, with the value of WCAG 1\.4\.6 Contrast \(Enhanced\), level AAA: the audit asks for enhanced contrast for the text of high contrast themes\.\n/);
  // The same measure of the same two keys is one line, with every check that has it
  assert.equal(names(rows(contrast.part('Contrast opportunities'), 2).find(([check]) => check?.includes('`Token: comment selected`'))?.[0]?.split('<br>')[0]).length, 14);
});

test('styles, missing colors, exceptions and color differences are apart, each result once', async () => {
  const general = (await audit(`${ORACLE}/dark.json`, { config: CONFIG })).part('Additional observations');
  assert.match(general, /\n- \*\*Styles not set by the theme \(7\):\*\* `Style \(WCAG 1\.4\.1\): comment in italic`, .* It requires none of these styles: /);
  assert.match(general, /\n- \*\*Colors not resolved within the scope of the audit \(8\):\*\* /);
  assert.match(general, /\n- \*\*Syntax color distinctions below 7 under simulated achromatopsia \(21\):\*\* `keyword \/ function` 0\.0, /);
  assert.match(general, /\n- \*\*Ignored by the configuration \(2\),\*\* with the reason that it gives:\n {2}- `Line numbers` \(4\.32, minimum 4\.5\): A failing check, ignored in one theme\.\n {2}- `keyword \/ function` \(normal vision 0\.0; it covers 15 pairs of syntax contexts, 15 of them below the minimum in these visions: .*\): A failing pair, /);
  const colors = { '365DayNight.statusBarButton': '#CDD6F0', 'statusBar.foreground': '#CDD6F4', 'statusBar.background': '#11111B' };
  const strict = await observe({ colors }, { strict: true });
  assert.match(strict.part('Additional observations'), /\n- \*\*A color difference that strict mode expects:\*\* `Status bar button distinct from the status bar text` has a CIE76 difference of \d+\.\d, for a minimum of 15 \(strict mode rule\), between `#CDD6F0` .* It is not a contrast ratio\.\n/);
  assert.ok(!strict.part('Contrast opportunities').includes('Status bar button distinct'), 'a color difference is not a contrast ratio');
  // Strict mode: each key, scope and rule that the theme does not give, once, and none that it gives
  const missing = (title: string) => names(strict.part('Additional observations').split('\n').find((line) => line.startsWith(`- **${title}`))?.split(':** ')[1]?.split('. ')[0]);
  const keys = missing('Keys that the theme does not set');
  assert.deepEqual(keys, [...new Set(keys)].sort());
  assert.ok(keys.includes('testing.iconPassed') && keys.includes('editorLineNumber.foreground') && Object.keys(colors).every((key) => !keys.includes(key)));
  assert.ok(missing('Scopes that no rule of `tokenColors` colors').includes('constant.numeric'));
  assert.ok(missing('Rules of `semanticTokenColors` not set by the theme').includes('parameter'));
  for (const [file, options] of CASES) {
    const entry = await audit(file, options);
    const part = entry.part('Additional observations');
    const exceptions = part.split('\n').filter((l) => l.startsWith('  - ')).length;
    assert.equal(exceptions, (entry.theme.checks ?? []).filter((check) => check.ignored !== undefined && wouldFail(check, entry.report.strict)).length + pairGroups(entry.theme.distinctions ?? []).filter(([d]) => d?.ignored !== undefined).length, file);
  }
});

test('no color is suggested: each one is in the report or its details', async () => {
  for (const [file, options] of CASES) {
    const { report, details, text } = await audit(file, options);
    const known = new Set(JSON.stringify([report, details]).toUpperCase().match(/#[0-9A-F]{6}(?:[0-9A-F]{2})?/g));
    for (const color of text.toUpperCase().match(/#[0-9A-F]{6}(?:[0-9A-F]{2})?/g) ?? []) assert.ok(known.has(color), color);
  }
});

test('the review neither judges nor promises', async () => {
  for (const [file, options] of CASES) {
    const { text } = await audit(file, options);
    // Without the names of the checks, keys and pairs, such as `error / warning`, nor the one of the test results, the
    // technical part, and the reasons of a configuration
    const words = text.split('\n## ').filter((part) => !part.startsWith('Technical audit result')).join('\n').split('\n').filter((line) => !line.startsWith('  - ')).join('\n').replace(/`[^`]*`|Passed and failed tests/g, '');
    // The opacities that VS Code gives to a text are facts, not a proportion of the results
    assert.doesNotMatch(words, /\b(?:scores?|severe|severity|critical|serious|bad|poor|wrong|error|violat\w*|inaccessible|must fix|should|fail(?:s|ed|ure|ures)?|guarantee\w*|compliant|fix(?:es)?|confused|illegible|unreadable)\b/i, file);
    assert.doesNotMatch(words.replace(/\bat (?:50|60)%/g, ''), /\d\s?%/);
  }
});
