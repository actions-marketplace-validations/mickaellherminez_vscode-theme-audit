// The automatic control of general mode (test/golden-control.ts), with rules written for these tests only: none of them
// is about VS Code, except the text that the terminal corrects. The outputs that it must accept are written by hand from
// those of the reference, with colors that the theme files give, or that VS Code showed, and contrasts computed apart,
// so that the control does not prove itself.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, test } from 'node:test';

import type { Check } from '../src/audit.ts';
import { markdownReport } from '../src/markdown.ts';
import { auditPaths, textReport } from '../src/report.ts';
import type { Report, ThemeReport } from '../src/report.ts';
import { loadTheme } from '../src/theme.ts';
import type { UiTheme } from '../src/theme.ts';
import { drawn, expectedOutput as computeOutput, expectedReport, reportDifferences, syntaxField, unusedRules, unusedTextChanges } from './golden-control.ts';
import type { Expected, Writers } from './golden-control.ts';
import { LEGACY_RULES as RULES, LEGACY_SYNTAX_CHANGES as SYNTAX_CHANGES, LEGACY_TEXT_CHANGES } from './golden-0.2.2.ts';
import { LEGACY_0_3_0_RULES } from './golden-0.3.0.ts';
import { RULES as CURRENT_RULES } from './golden-rules.ts';
import type { Measure, Rule, TextChange } from './golden-rules.ts';
import { ROOT, compareOutput, readManifest, run, storedText } from './golden.ts';

// The hand-computed mutations below use the retained 0.2.2 fixture, independently of the active reference.
const LEGACY = join(ROOT, 'test', 'data', 'golden', '0.2.2');
const manifest = readManifest(LEGACY);
const expectedOutput: typeof computeOutput = (expected, format, output, options) => computeOutput(expected, format, output, { changes: LEGACY_TEXT_CHANGES, ...options });

/** What the reference wrote on stdout for a scenario. */
function output(name: string): string {
  const entry = manifest.scenarios[name];
  assert.ok(entry, name);
  return storedText(entry.stdout, LEGACY);
}

const expect = (json: string, rules: readonly Rule[]) => expectedReport(json, rules, (name) => resolve(ROOT, name));

/** A JSON report changed by hand. */
function edit(json: string, change: (report: Report) => void): string {
  const report = JSON.parse(json) as Report;
  change(report);
  return `${JSON.stringify(report, null, 2)}\n`;
}

function themeOf(report: Report, label: string): ThemeReport & { checks: Check[] } {
  const theme = report.themes.find((t) => t.label === label);
  assert.ok(theme?.checks, label);
  return theme as ThemeReport & { checks: Check[] };
}

function indexOf(theme: { checks: Check[] }, label: string): number {
  const index = theme.checks.findIndex((check) => check.label === label);
  assert.notEqual(index, -1, label);
  return index;
}

function checkOf(theme: { checks: Check[] }, label: string): Check {
  const check = theme.checks[indexOf(theme, label)];
  assert.ok(check);
  return check;
}

/** Whether the control accepts a JSON report, byte for byte or as outside the environment of the reference. */
const accepts = (expected: Expected, json: string, actual: string, exact: boolean) => compareOutput(expectedOutput(expected, 'json', json), actual, true, exact).same;

/** A rule about the dark theme of the test extension: #1B2230 is its editor background. */
const rule = (before: string, after: Measure | null): Rule => ({ task: `Test: ${before}`, why: 'a rule written for this test', types: ['vs-dark'], before, after });

const ACCENT = rule('badge.foreground / badge.background', {
  // A color that the extension contributes, on a color of the theme
  label: 'Test: accent / status bar', color: 'oracle.accent', on: ['statusBar.background', 'editor.background'], minimum: 4.5, information: false,
});
const CURSOR = rule('Cursor', {
  // The same label, on a transparent color: #4C566A80 over the editor
  label: 'Cursor', color: 'editorCursor.foreground', on: ['selection.background', 'editor.background'], minimum: 3, information: false,
});
const REMOVED = rule('statusBar.debuggingForeground / statusBar.debuggingBackground', null);
const FOCUS = rule('Focus indicator', { label: 'Focus indicator', color: 'focusBorder', on: ['editor.background'], minimum: 7, information: true });
const LINK = rule('textLink.foreground / editor.background', {
  // A minimum for each theme type
  label: 'Test: link', color: 'textLink.foreground', on: ['editor.background'], minimum: { vs: 4.5, 'vs-dark': 5.5, 'hc-black': 7, 'hc-light': 7 }, information: false,
});
const MISSING = rule('Active line number', {
  // terminal.background has no default
  label: 'Test: no color', color: 'editorLineNumber.activeForeground', on: ['terminal.background', 'editor.background'], minimum: 4.5, information: false,
});
const TEST_RULES = [ACCENT, CURSOR, REMOVED, FOCUS, LINK, MISSING];

/** What these rules give, written by hand, in the order of the report. */
const oracle = output('oracle-json');
const withTestRules = edit(oracle, (report) => {
  const theme = themeOf(report, 'Oracle Dark');
  const replace = (label: string, ...checks: Check[]) => { theme.checks.splice(indexOf(theme, label), 1, ...checks); };
  replace('badge.foreground / badge.background', { label: 'Test: accent / status bar', value: 3.6152102892567393, minimum: 4.5, status: 'fail', colors: ['#C586C0', '#3B4252'] });
  replace('Cursor', { label: 'Cursor', value: 5.019765746252702, minimum: 3, status: 'pass', colors: ['#AEAFAD', '#343C4D'] });
  replace('statusBar.debuggingForeground / statusBar.debuggingBackground');
  replace('Focus indicator', { label: 'Focus indicator', value: 3.783071903469908, minimum: 7, status: 'fail', colors: ['#007FD4', '#1B2230'], information: true });
  replace('textLink.foreground / editor.background', { label: 'Test: link', value: 5.19113969824783, minimum: 5.5, status: 'fail', colors: ['#3794FF', '#1B2230'] });
  replace('Active line number', { label: 'Test: no color', value: null, minimum: 4.5, status: 'missing' });
  // One check less; the accent and the link now fail, and the removed check failed
  assert.deepEqual(theme.summary, { checks: 263, failed: 16, missing: 8, information: 7, pairs: 148, confused: 84, ignored: 0 });
  theme.summary = { checks: 262, failed: 17, missing: 9, information: 8, pairs: 148, confused: 84, ignored: 0 };
  assert.equal(report.summary.failures, 513);
  report.summary.failures = 514;
});

test('a declared change is measured from the theme file, and the summaries follow', () => {
  const expected = expect(oracle, TEST_RULES);
  assert.ok(accepts(expected, oracle, withTestRules, false));
  assert.deepEqual(reportDifferences(expected, withTestRules), []);
  assert.equal(expected.exitCode, 1);
  // Each rule is about one theme of this report, where it changes one result
  assert.deepEqual(expected.changed, new Map(TEST_RULES.map((r) => [r, 1])));
  // The text and Markdown reports expected have the same changes
  const text = expectedOutput(expected, 'text', output('oracle-text'));
  assert.equal(text, textReport(JSON.parse(withTestRules) as Report));
  assert.ok(text.includes('\n  FAIL     Test: accent / status bar: #C586C0 on #3B4252  3.62 < 4.5\n'));
  assert.ok(text.includes('\n  FAIL     Test: link: #3794FF on #1B2230  5.19 < 5.5\n'));
  assert.equal(expectedOutput(expected, 'markdown', output('oracle-markdown')), markdownReport(JSON.parse(withTestRules) as Report));
});

test('a difference without a rule fails, and so does a rule that the sources do not apply', () => {
  const none = expect(oracle, []);
  assert.ok(accepts(none, oracle, oracle, true));
  assert.deepEqual(reportDifferences(none, oracle), []);
  const all = expect(oracle, TEST_RULES);
  for (const exact of [true, false]) {
    assert.ok(!accepts(none, oracle, withTestRules, exact));
    assert.ok(!accepts(all, oracle, oracle, exact));
  }
  const without = reportDifferences(none, withTestRules).join('\n');
  assert.match(without, /^Oracle Dark: the check "badge\.foreground \/ badge\.background" is not there$/m);
  assert.match(without, /^Oracle Dark: the check "Test: accent \/ status bar" is there without a rule$/m);
  assert.match(without, /^Oracle Dark: the check "Cursor" changes without a rule: .*"#343C4D".* instead of .*"#1B2230"/m);
  const unapplied = reportDifferences(all, oracle).join('\n');
  assert.match(unapplied, /^Oracle Dark: the check "Cursor" is not what its rule gives \(Test: Cursor\): .*"#1B2230".* instead of .*"#343C4D"/m);
  assert.match(unapplied, /^Oracle Dark: the check "statusBar\.debuggingForeground \/ statusBar\.debuggingBackground" is there without a rule$/m);
  // Each rule is needed: without it, the report is refused
  for (const left of TEST_RULES) {
    const fewer = expect(oracle, TEST_RULES.filter((r) => r !== left));
    assert.ok(!accepts(fewer, oracle, withTestRules, false), left.before);
    assert.ok(reportDifferences(fewer, withTestRules).some((line) => line.includes('without a rule')), left.before);
  }
});

test('a rule that changes no result is not used', () => {
  // The same colors, from a key that has none and the one that VS Code reads then: the result stays the same
  const unchanged = rule('Bracket pair 1', { label: 'Bracket pair 1', color: 'editorBracketHighlight.foreground1', on: [['terminal.background', 'panel.background'], 'editor.background'], minimum: 4.5, information: false });
  const unknown = rule('No such check', null);
  const elsewhere = { ...rule('Cursor', null), types: [] };
  const expected = expect(oracle, [...TEST_RULES, unchanged, unknown, elsewhere]);
  assert.ok(accepts(expected, oracle, withTestRules, false));
  assert.deepEqual(unusedRules([...TEST_RULES, unchanged, unknown, elsewhere], [expected]), [unchanged, unknown, elsewhere]);
  assert.deepEqual(unusedRules(TEST_RULES, [expect(oracle, []), expected]), []);
  assert.deepEqual(unusedRules(TEST_RULES, []), TEST_RULES);
});

describe('an error in a report is refused, with a rule or not', () => {
  const PLAIN = 'Editor: text / background';
  const errors: [string, (theme: ThemeReport & { checks: Check[] }) => void, RegExp][] = [
    ['a status', (theme) => { checkOf(theme, PLAIN).status = 'fail'; }, /the check "Editor: text \/ background" changes without a rule: /],
    ['a color', (theme) => { checkOf(theme, PLAIN).colors = ['#D8DEE9', '#1B2231']; }, /the check "Editor: text \/ background" changes without a rule: /],
    ['a minimum', (theme) => { checkOf(theme, PLAIN).minimum = 4.4; }, /the check "Editor: text \/ background" changes without a rule: /],
    ['a check removed', (theme) => { theme.checks.splice(indexOf(theme, PLAIN), 1); }, /the check "Editor: text \/ background" is not there/],
    ['a check added', (theme) => { theme.checks.push({ label: 'Test: one more', value: 21, minimum: 4.5, status: 'pass', colors: ['#FFFFFF', '#000000'] }); }, /the check "Test: one more" is there without a rule/],
    ['a pair', (theme) => { (theme.distinctions?.[0] ?? assert.fail()).deltaE2000 += 0.001; }, /"distinctions" changes without a rule/],
    ['the order', (theme) => { theme.checks.push(...theme.checks.splice(0, 1)); }, /the order of the checks changes/],
  ];
  // The same three errors on a result that a rule gives
  const ruled: typeof errors = [
    ['the status of a rule', (theme) => { checkOf(theme, 'Test: link').status = 'pass'; }, /the check "Test: link" is not what its rule gives \(Test: textLink/],
    ['the color of a rule', (theme) => { checkOf(theme, 'Test: link').colors = ['#3794FF', '#1B2231']; }, /the check "Test: link" is not what its rule gives/],
    ['the minimum of a rule', (theme) => { checkOf(theme, 'Test: link').minimum = 4.5; }, /the check "Test: link" is not what its rule gives/],
    ['a failure instead of an information', (theme) => { delete checkOf(theme, 'Focus indicator').information; }, /the check "Focus indicator" is not what its rule gives/],
  ];
  for (const [kind, rules, actual, all] of [['without a rule', [], oracle, errors], ['with rules', TEST_RULES, withTestRules, [...errors, ...ruled]]] as const) {
    const expected = expect(oracle, rules);
    for (const [error, change, message] of all) {
      test(`${kind}: ${error}`, () => {
        assert.ok(accepts(expected, oracle, actual, false));
        const wrong = edit(actual, (report) => { change(themeOf(report, 'Oracle Dark')); });
        assert.notEqual(wrong, actual);
        for (const exact of [true, false]) assert.ok(!accepts(expected, oracle, wrong, exact));
        const found = reportDifferences(expected, wrong);
        assert.ok(found.some((line) => line.startsWith('Oracle Dark: ') && message.test(line)), found.join('\n'));
      });
    }
  }
  test('elsewhere in the report', () => {
    const expected = expect(oracle, []);
    const others: [string, (report: Report) => void, string][] = [
      ['a warning of a theme', (report) => { themeOf(report, 'Oracle Light').warnings.pop(); }, 'Oracle Light: "warnings" changes without a rule'],
      ['achromatopsia', (report) => { themeOf(report, 'Oracle Light').achromatopsia?.pop(); }, 'Oracle Light: "achromatopsia" changes without a rule'],
      ['a summary', (report) => { (themeOf(report, 'Oracle Light').summary ?? assert.fail()).failed--; }, 'Oracle Light: "summary" changes without a rule'],
      ['an error', (report) => { themeOf(report, 'Oracle Light').error = 'not read'; }, 'Oracle Light: "error" changes without a rule'],
      ['a warning of the report', (report) => { report.warnings.push('one more'); }, '"warnings" changes without a rule'],
      ['the failures of the report', (report) => { report.summary.failures--; }, '"summary" changes without a rule'],
      ['a theme', (report) => { report.themes.pop(); }, 'Oracle High Contrast Light: the theme is not there'],
    ];
    for (const [name, change, message] of others) {
      const wrong = edit(oracle, change);
      for (const exact of [true, false]) assert.ok(!accepts(expected, oracle, wrong, exact), name);
      assert.ok(reportDifferences(expected, wrong).includes(message), name);
    }
  });
});

test('the configuration applies to the result of a rule: its thresholds, and its exceptions by label', () => {
  const numbers = (label: string, minimum: number) => rule('Line numbers', { label, color: 'editorLineNumber.foreground', on: ['editor.background'], minimum, information: false });
  const result = (name: string, r: Rule) => {
    const { report, exitCode } = expect(output(name), [r]);
    const theme = themeOf(report, 'Oracle Dark');
    return { check: checkOf(theme, r.after?.label ?? ''), summary: theme.summary, exitCode };
  };
  const summaryOf = (name: string) => themeOf(JSON.parse(output(name)) as Report, 'Oracle Dark').summary ?? assert.fail();
  const measured = { value: 4.317608886674965, colors: ['#858585', '#1B2230'] };
  const isClose = (check: Check, expected: object) => { assert.ok(compareOutput(JSON.stringify(expected), JSON.stringify(check), true, false).same, JSON.stringify(check)); };

  // exceptions.json ignores the line numbers of this theme: an exception follows the label, not the colors
  const kept = result('exceptions-json', numbers('Line numbers', 5));
  isClose(kept.check, { label: 'Line numbers', value: measured.value, minimum: 5, status: 'fail', colors: measured.colors, ignored: 'A failing check, ignored in one theme.' });
  assert.deepEqual(kept.summary, summaryOf('exceptions-json'));
  const renamed = result('exceptions-json', numbers('Test: line numbers', 4.5));
  isClose(renamed.check, { label: 'Test: line numbers', value: measured.value, minimum: 4.5, status: 'fail', colors: measured.colors });
  const before = summaryOf('exceptions-json');
  assert.deepEqual(renamed.summary, { ...before, failed: before.failed + 1, ignored: before.ignored - 1 });

  // precision.json sets the threshold of text to 4.32: it replaces the minimum of 4.5, and no other one
  isClose(result('precision-extension-json', numbers('Test: text', 4.5)).check, { label: 'Test: text', value: measured.value, minimum: 4.32, status: 'fail', colors: measured.colors });
  isClose(result('precision-extension-json', numbers('Test: other', 4.3)).check, { label: 'Test: other', value: measured.value, minimum: 4.3, status: 'pass', colors: measured.colors });
});

describe('the warnings about the exceptions follow the results that the rules give', () => {
  // exceptions.json names "Cursor", which passes everywhere, and "Line numbers" twice: in Oracle Dark, where it is the only
  // result below its minimum, and in a theme that the extension does not have
  const json = output('exceptions-json');
  const FILE = 'test/data/golden/fixtures/exceptions.json: ';
  const [CURSOR_PASSES, UNKNOWN, SEPIA, PAIR] = [
    'the check "Cursor" passes: the exception can be removed', 'the check "No such check" matches nothing: fix its name or remove it',
    'the check "Line numbers" of the theme "Oracle Sepia" matches nothing: fix its name or remove it', 'the pair error / info passes: the exception can be removed',
  ];
  const NUMBERS_PASS = 'the check "Line numbers" of the theme "Oracle Dark" passes: the exception can be removed';
  const gives = (label: string, theme: string) => `the check "Line numbers" of the theme "${theme}" matches nothing: ${label} replaces it in general mode, with other colors: fix its name or remove it`;
  const numbers = (label: string, minimum: number) => rule('Line numbers', { label, color: 'editorLineNumber.foreground', on: ['editor.background'], minimum, information: false });
  const cursor = (minimum: number, information = false) => rule('Cursor', { label: 'Cursor', color: 'editorCursor.foreground', on: ['editor.background'], minimum, information });
  /** The warnings written by hand, in the order of the configuration, after the one that the reference has before them. */
  const cases: [string, readonly Rule[], readonly string[]][] = [
    ['a rule about a check that no exception names', [LINK], [CURSOR_PASSES, UNKNOWN, SEPIA, PAIR]],
    ['an exception that keeps a failure out, where it passed', [cursor(22)], [UNKNOWN, SEPIA, PAIR]],
    ['the same for a result for information, as the reference does for a style', [cursor(22, true)], [UNKNOWN, SEPIA, PAIR]],
    ['an exception that passes, where it kept a failure out', [numbers('Line numbers', 3)], [NUMBERS_PASS, CURSOR_PASSES, UNKNOWN, SEPIA, PAIR]],
    ['both', [cursor(22), numbers('Line numbers', 3)], [NUMBERS_PASS, UNKNOWN, SEPIA, PAIR]],
    ['a check that is removed', [rule('Line numbers', null)], ['the check "Line numbers" of the theme "Oracle Dark" matches nothing: fix its name or remove it', CURSOR_PASSES, UNKNOWN, SEPIA, PAIR]],
    ['a check with a new label', [numbers('Test: new', 4.5)], [gives('"Test: new"', 'Oracle Dark'), CURSOR_PASSES, UNKNOWN, gives('"Test: new"', 'Oracle Sepia'), PAIR]],
    ['a check with a new label by theme type', [numbers('Test: new', 4.5), { ...numbers('Test: other', 7), types: ['hc-black', 'hc-light'] }],
      [gives('"Test: new" or "Test: other"', 'Oracle Dark'), CURSOR_PASSES, UNKNOWN, gives('"Test: new" or "Test: other"', 'Oracle Sepia'), PAIR]],
    ['a check with a new label in another theme type only', [{ ...numbers('Test: new', 4.5), types: ['vs'] }], [CURSOR_PASSES, UNKNOWN, gives('"Test: new"', 'Oracle Sepia'), PAIR]],
    ['a new label that another exception names', [rule('badge.foreground / badge.background', { ...(numbers('No such check', 22).after ?? assert.fail()) })], [CURSOR_PASSES, SEPIA, PAIR]],
  ];
  for (const [name, rules, warnings] of cases) {
    test(name, () => {
      const expected = expect(json, rules);
      const list = warnings.map((warning) => FILE + warning);
      assert.deepEqual(expected.report.warnings, list);
      // The report of the reference, with the results of these rules and these warnings, and nothing else
      const actual = `${JSON.stringify({ ...expected.report, warnings: list }, null, 2)}\n`;
      assert.ok(accepts(expected, json, actual, true));
      assert.deepEqual(reportDifferences(expected, actual), []);
      // Each warning is needed, once, at its place, with its words; and nothing else is accepted
      const wrong: [string, string[]][] = [
        ...list.map((warning, i): [string, string[]] => [`without ${warning}`, list.toSpliced(i, 1)]),
        ...list.map((warning, i): [string, string[]] => [`twice ${warning}`, list.toSpliced(i, 0, warning)]),
        ...list.map((warning, i): [string, string[]] => [`another word in ${warning}`, list.with(i, warning.replace(/remove(d|)/, 'delete$1'))]),
        ['another order', [...list].reverse()], ['one more', [...list, `${FILE}the check "Cursor" passes`]],
      ];
      const reference = expected.reference.warnings;
      if (reference.join('\n') !== list.join('\n')) wrong.push(['the warnings of the reference', reference]);
      for (const [error, others] of wrong) {
        const report = `${JSON.stringify({ ...expected.report, warnings: others }, null, 2)}\n`;
        for (const exact of [true, false]) assert.ok(!accepts(expected, json, report, exact), error);
        assert.deepEqual(reportDifferences(expected, report), ['"warnings" changes without a rule'], error);
      }
      // The text and Markdown reports say the same
      assert.deepEqual(expectedOutput(expected, 'text', output('exceptions-text')).split('\n').filter((line) => line.startsWith('warning: ')), list.map((warning) => `warning: ${warning}`));
      assert.equal(expectedOutput(expected, 'markdown', output('exceptions-markdown')), markdownReport(expected.report));
    });
  }

  test('refused: an exception for the former label that applies to the new check, and a new label that is not the one of the rule', () => {
    const renamed = numbers('Test: new', 4.5);
    const expected = expect(json, [renamed]);
    const actual = expectedOutput(expected, 'json', json);
    const applied = edit(actual, (report) => { checkOf(themeOf(report, 'Oracle Dark'), 'Test: new').ignored = 'A failing check, ignored in one theme.'; });
    assert.ok(!accepts(expected, json, applied, false));
    assert.match(reportDifferences(expected, applied).join('\n'), /^Oracle Dark: the check "Test: new" is not what its rule gives/m);
    const other = actual.replaceAll('matches nothing: \\"Test: new\\"', 'matches nothing: \\"Test: news\\"');
    assert.notEqual(other, actual);
    assert.ok(!accepts(expected, json, other, false));
  });

  test('refused: a reference whose warnings are not those that its own results give', () => {
    const without = edit(json, (report) => { report.warnings.splice(1, 1); });
    assert.throws(() => expect(without, [cursor(22)]), /does not write the warnings about the exceptions as/);
    const more = edit(json, (report) => { report.warnings.push(`${FILE}one more`); });
    assert.throws(() => expect(more, [cursor(22)]), /does not write the warnings about the exceptions as/);
  });

  test('published renames stay when a new rule adds a warning, and incorrect reference warnings are refused', () => {
    const recorded = readManifest().scenarios['renamed-json'] ?? assert.fail();
    const json = storedText(recorded.stdout);
    const renamed = rule('Command center: text', {
      label: 'Test: command center', color: 'commandCenter.foreground', on: ['titleBar.activeBackground', 'editor.background'],
      minimum: 4.5, information: false,
    });
    const expected = expect(json, [renamed]);
    const original = expected.reference.warnings;
    assert.match(original[0] ?? '', /inactiveSelectionBackground" replaces it in general mode/);
    const added = 'test/data/golden/fixtures/renamed.json: the check "Command center: text" of the theme "Modern UI Dark" matches nothing: "Test: command center" replaces it in general mode, with other colors: fix its name or remove it';
    assert.deepEqual(expected.report.warnings, [...original.slice(0, -1), added, ...original.slice(-1)]);
    const mutations = [
      original.slice(1), [...original, original[0] ?? assert.fail()], [...original].reverse(),
      original.with(0, (original[0] ?? '').replace('inactiveSelectionBackground', 'activeSelectionBackground')),
    ];
    for (const warnings of mutations) {
      assert.throws(() => expect(edit(json, (report) => { report.warnings = warnings; }), [renamed]), /does not write the warnings about the exceptions as/);
      const wrong = JSON.stringify({ ...expected.report, warnings });
      assert.deepEqual(reportDifferences(expected, wrong), ['"warnings" changes without a rule']);
    }
  });

  test('the other warnings stay, before these ones', () => {
    const others = ['an extension says something', `${FILE}the configuration lowers the minimum for something`];
    const { report } = expect(edit(json, ({ warnings }) => { warnings.unshift(...others); }), [cursor(22)]);
    assert.deepEqual(report.warnings, [...others, ...[UNKNOWN, SEPIA, PAIR].map((warning) => FILE + warning)]);
  });
});

describe('a text that the terminal corrects', () => {
  // VS Code 1.147.0 shows #B798F7 for the selected text #6524E9 on #65116E, with both renderers of its terminal: read on
  // the screen. #D7C5FC is what the same steps of 10% give for 7:1, computed apart, like each contrast.
  const LABEL = 'Terminal: selected text';
  const [DARK, HIGH_CONTRAST] = ['Surfaces Dark', 'Surfaces High Contrast Dark'];
  const shown = { value: 4.760282468614882, colors: ['#B798F7', '#65116E'] } satisfies Partial<Check>;
  const written = { value: 1.6045435804332036, colors: ['#6524E9', '#65116E'] } satisfies Partial<Check>;
  const reached7 = { value: 7.1457095456634505, colors: ['#D7C5FC', '#65116E'] } satisfies Partial<Check>;
  const other = { value: 4.7669442544839065, colors: ['#B798F8', '#65116E'] } satisfies Partial<Check>;
  const measured = {
    label: LABEL, color: ['terminal.selectionForeground', 'terminal.foreground'],
    on: ['terminal.selectionBackground', ['terminal.background', 'panel.background'], 'editor.background'],
    minimum: { vs: 4.5, 'vs-dark': 4.5, 'hc-black': 7, 'hc-light': 7 }, information: false,
  } satisfies Measure;
  // The minimum of the check is 7 in high contrast, and the one of the terminal stays 4.5
  const corrected: Rule = { ...rule(LABEL, { ...measured, terminalContrast: 4.5 }), types: ['vs-dark', 'hc-black'] };

  const surfaces = output('surfaces-json');
  /** A report with another result in a theme, and the counts that follow. */
  const give = (json: string, name: string, result: Partial<Check>) => edit(json, (report) => {
    const theme = themeOf(report, name);
    const before = checkOf(theme, LABEL);
    const after = { ...before, ...result };
    theme.checks[indexOf(theme, LABEL)] = after;
    const failures = Number(after.status === 'fail') - Number(before.status === 'fail');
    (theme.summary ?? assert.fail()).failed += failures;
    report.summary.failures += failures;
  });
  const right = give(give(surfaces, DARK, { ...shown, status: 'pass' }), HIGH_CONTRAST, { ...shown, status: 'fail' });
  const refuses = (rules: readonly Rule[], json: string, name: string, message: string) => {
    const expected = expect(surfaces, rules);
    for (const exact of [true, false]) assert.ok(!accepts(expected, surfaces, json, exact));
    const found = reportDifferences(expected, json);
    assert.ok(found.some((line) => line.startsWith(`${name}: the check "${LABEL}" ${message}`)), found.join('\n'));
  };

  test('the color that VS Code shows is accepted, with a minimum of 7 in high contrast', () => {
    // The control computes it: the reference does not give it
    assert.ok(!surfaces.includes('#B798F7'));
    assert.deepEqual([DARK, HIGH_CONTRAST].map((name) => {
      const { minimum, status, colors } = checkOf(themeOf(JSON.parse(surfaces) as Report, name), LABEL);
      return { minimum, status, colors };
    }), [{ minimum: 4.5, status: 'fail', colors: written.colors }, { minimum: 7, status: 'fail', colors: written.colors }]);
    const expected = expect(surfaces, [corrected]);
    assert.ok(accepts(expected, surfaces, right, false));
    assert.deepEqual(reportDifferences(expected, right), []);
    assert.deepEqual(expected.changed, new Map([[corrected, 2]]));
    assert.deepEqual([DARK, HIGH_CONTRAST].map((name) => checkOf(themeOf(expected.report, name), LABEL).status), ['pass', 'fail']);
  });

  const errors: [string, string, Partial<Check>][] = [
    ['the color that the theme writes', DARK, { ...written, status: 'fail' }],
    ['the color that the theme writes, in high contrast', HIGH_CONTRAST, { ...written, status: 'fail' }],
    ['another color', DARK, { ...other, status: 'pass' }],
    ['another color, in high contrast', HIGH_CONTRAST, { ...other, status: 'fail' }],
    ['a color corrected to the minimum of the check, in high contrast', HIGH_CONTRAST, { ...reached7, status: 'pass' }],
    ['another status', DARK, { ...shown, status: 'fail' }],
    ['another status, in high contrast', HIGH_CONTRAST, { ...shown, status: 'pass' }],
    ['the minimum of the terminal, in high contrast', HIGH_CONTRAST, { ...shown, minimum: 4.5, status: 'pass' }],
  ];
  for (const [error, name, result] of errors) {
    test(`refused: ${error}`, () => {
      const wrong = give(right, name, result);
      assert.notEqual(wrong, right);
      refuses([corrected], wrong, name, `is not what its rule gives (Test: ${LABEL})`);
    });
  }

  test('refused: a correction that no rule declares, or that its rule leaves out or gives with another ratio', () => {
    const without = { ...corrected, after: measured };
    const other7 = { ...corrected, after: { ...measured, terminalContrast: 7 } };
    for (const name of [DARK, HIGH_CONTRAST]) {
      refuses([], right, name, 'changes without a rule');
      refuses([without], right, name, 'is not what its rule gives');
      refuses([other7], right, name, 'is not what its rule gives');
    }
    // What these two rules give: the color of the theme, and the one corrected to 7
    const results = (r: Rule) => [DARK, HIGH_CONTRAST].map((name) => checkOf(themeOf(expect(surfaces, [r]).report, name), LABEL).colors);
    assert.deepEqual(results(without), [written.colors, written.colors]);
    assert.deepEqual(results(other7), [reached7.colors, reached7.colors]);
  });

  test('a text that already has the contrast of the terminal keeps its color', () => {
    const text: Rule = {
      ...rule('Terminal: text / background', {
        label: 'Terminal: text / background', color: 'terminal.foreground', on: [['terminal.background', 'panel.background'], 'editor.background'],
        terminalContrast: 4.5, minimum: 4.5, information: false,
      }), types: ['vs-dark', 'vs'],
    };
    const expected = expect(surfaces, [text]);
    assert.equal(expected.ruled.size, 2);
    assert.deepEqual(unusedRules([text], [expected]), [text]);
    assert.equal(expectedOutput(expected, 'json', surfaces), surfaces);
  });
});

test('the exit code follows the results', () => {
  // The 48 themes pass: one failure is enough to change the exit code, an information is not
  const json = output('365-json');
  const cursor = (minimum: number, information: boolean): Rule => ({
    ...rule('Cursor', { label: 'Cursor', color: 'editorCursor.foreground', on: ['editor.background'], minimum, information }), types: ['vs'],
  });
  const light = (JSON.parse(json) as Report).themes.filter((theme) => theme.uiTheme === 'vs').length;
  assert.ok(light > 0);
  const codes = [cursor(3, false), cursor(22, false), cursor(22, true)].map((r) => {
    const { exitCode, report } = expect(json, [r]);
    return [exitCode, report.summary.failures, report.summary.themesWithFailures];
  });
  assert.deepEqual(codes, [[0, 0, 0], [1, light, light], [0, 0, 0]]);
  // A theme that cannot be read keeps its own
  assert.equal(expect(output('unreadable-theme-json'), [cursor(22, false)]).exitCode, 2);
});

describe('for the same results, the text and Markdown reports keep the wording of the reference', () => {
  // Two changes of the sources that only show in general mode. The sources also write the expected report, so that once a
  // rule applies, the same change is on both sides: only the report of the reference, written again, shows it.
  const sources: Writers = {
    text: (report) => textReport(report).split('\n').map((line, index) => (index === 0 && !report.strict ? `${line}, general` : line)).join('\n'),
    markdown: (report) => markdownReport(report).replace('\nMode: general.\n', '\nMode: general audit.\n'),
  };
  for (const [format, line] of [['text', 1], ['markdown', 8]] as const) {
    test(`a change of the ${format} report in general mode is refused, without a rule and with rules`, () => {
      // In strict mode, the sources still write the report of the reference
      assert.equal(sources[format](JSON.parse(output('oracle-json-strict')) as Report), output(`oracle-${format}-strict`));
      const message = new RegExp(`for the same results, the ${format} report is not the one that .* writes, at line ${String(line)}:`);
      for (const rules of [[], TEST_RULES]) {
        assert.throws(() => expectedOutput(expect(oracle, rules), format, output(`oracle-${format}`), { sources }), message);
      }
    });
  }

  test('the functions of the reference also show a change about a kind of result that it never gives', () => {
    // A contrast for information, left out of the counts: the references have none, so their reports stay the same
    const counted = (report: Report): Report => ({
      ...report, themes: report.themes.map((theme) => ({ ...theme, checks: (theme.checks ?? []).filter((check) => check.information !== true || typeof check.minimum === 'string') })),
    });
    const wrong: Writers = { text: (report) => textReport(counted(report)), markdown: (report) => markdownReport(counted(report)) };
    const published: Writers = { text: textReport, markdown: markdownReport };
    const expected = expect(oracle, [FOCUS]);
    for (const format of ['text', 'markdown'] as const) {
      const actual = wrong[format](expected.report);
      const wanted = (writers: { sources: Writers; published?: Writers }) => expectedOutput(expected, format, output(`oracle-${format}`), { ...writers, changes: [] });
      assert.notEqual(wanted({ sources: wrong, published }), actual);
      assert.equal(wanted({ sources: wrong, published }), published[format](expected.report));
      // Without them, as in the golden tests, the change is on both sides: only --compare has these functions
      assert.equal(wanted({ sources: wrong }), actual);
    }
  });
});

describe('a text that VS Code draws partly transparent', () => {
  // The two high contrast themes of modern-ui, where VS Code 1.147.0 shows these colors: read on the screen. The contrasts
  // are computed apart.
  const [DARK, LIGHT] = ['Modern UI High Contrast Dark', 'Modern UI High Contrast Light'];
  const [TAB, CENTER] = ['tab.inactiveForeground / tab.inactiveBackground', 'Command center: text'];
  const json = output('modern-ui-json');
  const hc = (before: string, after: Omit<Measure, 'minimum' | 'information'>): Rule => ({ ...rule(before, { ...after, minimum: 7, information: false }), types: ['hc-black', 'hc-light'] });
  const tab = { label: 'Test: tab', color: 'foreground', on: [['editorGroupHeader.connectedTabsBackground', 'editor.background'], 'editor.background'] };
  const center = { label: CENTER, color: 'commandCenter.foreground', on: ['titleBar.activeBackground', 'editor.background'] };
  const rules = [hc(TAB, { ...tab, opacity: 50 }), hc(CENTER, { ...center, opacity: 60 })];
  const shown: [string, string, string, Check][] = [
    [DARK, TAB, 'Test: tab', { label: 'Test: tab', value: 3.155141455455107, minimum: 7, status: 'fail', colors: ['#805300', '#000000'] }],
    [DARK, CENTER, CENTER, { label: CENTER, value: 3.2164446012433516, minimum: 7, status: 'fail', colors: ['#DF9999', '#B00000'] }],
    [LIGHT, TAB, 'Test: tab', { label: 'Test: tab', value: 3.256062605554633, minimum: 7, status: 'fail', colors: ['#8080FF', '#FFFFFF'] }],
    [LIGHT, CENTER, CENTER, { label: CENTER, value: 5.352622184957245, minimum: 7, status: 'fail', colors: ['#665C00', '#FFE600'] }],
  ];
  /** The report of the reference with these results, and the counts that follow. */
  const give = (results: readonly (typeof shown)[number][]) => edit(json, (report) => {
    for (const [name, before, , after] of results) {
      const theme = themeOf(report, name);
      const index = indexOf(theme, before);
      const summary = theme.summary ?? assert.fail();
      const count = (status: Check['status']) => Number(after.status === status) - Number(theme.checks[index]?.status === status);
      // The background of an inactive tab has no default in high contrast: the reference does not measure this check
      summary.missing += count('missing');
      summary.failed += count('fail');
      report.summary.failures += count('fail');
      theme.checks[index] = after;
    }
  });
  const right = give(shown);

  test('the colors that VS Code shows are accepted', () => {
    // The control computes them: the reference does not give them
    for (const color of ['#805300', '#DF9999', '#8080FF', '#665C00']) assert.ok(!json.includes(color));
    const expected = expect(json, rules);
    assert.ok(accepts(expected, json, right, false));
    assert.deepEqual(reportDifferences(expected, right), []);
    assert.deepEqual(expected.changed, new Map(rules.map((r) => [r, 2])));
  });

  const errors: [string, number, Partial<Check>][] = [
    ['the color of the theme, at 100%', 1, { value: 7.3787221085306856, status: 'pass', colors: ['#FFFFFF', '#B00000'] }],
    ['the opacity of another text', 0, { value: 4.0749, colors: ['#996300', '#000000'] }],
    ['an opacity rounded to 8 bits: 0x80 for 50%', 2, { value: 3.2867, colors: ['#7F7FFF', '#FFFFFF'] }],
    ['a channel one unit away', 3, { value: 5.3526, colors: ['#665C01', '#FFE600'] }],
    ['another status', 0, { status: 'pass' }],
    ['another minimum', 2, { minimum: 3, status: 'pass' }],
    ['information instead of a failure', 3, { information: true }],
  ];
  for (const [error, index, result] of errors) {
    test(`refused: ${error}`, () => {
      const wrong = give(shown.map(([name, before, label, after], i) => [name, before, label, i === index ? { ...after, ...result } : after]));
      const expected = expect(json, rules);
      for (const exact of [true, false]) assert.ok(!accepts(expected, json, wrong, exact));
      const [name, , label] = shown[index] ?? assert.fail();
      assert.ok(reportDifferences(expected, wrong).some((line) => line.startsWith(`${name}: the check "${label}" is not what its rule gives`)), reportDifferences(expected, wrong).join('\n'));
    });
  }

  test('refused: an opacity that no rule declares, or that its rule leaves out or gives with another number', () => {
    for (const [name, list] of Object.entries({
      none: [], without: [hc(TAB, tab), hc(CENTER, center)], other: [hc(TAB, { ...tab, opacity: 60 }), hc(CENTER, { ...center, opacity: 50 })],
    })) {
      assert.ok(!accepts(expect(json, list), json, right, false), name);
      assert.ok(reportDifferences(expect(json, list), right).length >= 4, name);
    }
  });

  test('an exact mix, rounded once for each channel, the halves up', () => {
    assert.deepEqual([
      drawn('#FFFFFF', '#000000', 60), drawn('#F0F3F6', '#0A0C10', 60), drawn('#000000', '#FFFFFF', 60), drawn('#010101', '#000000', 50), drawn('#123456', '#FEDCBA', 100), drawn('#123456', '#FEDCBA', 0),
      // Its own transparency, then the opacity: 0xE6 of 255, and 60% of it
      drawn('#2F2A20E6', '#E2D9C4', 60), drawn('#FFFFFF00', '#123456', 60),
    ], ['#999999', '#94979A', '#666666', '#010101', '#123456', '#FEDCBA', '#817A6B', '#123456']);
  });
});

describe('a contrast given for information', () => {
  // No dark text at 60% reaches 7:1, so this one is for information in a light theme, and a failure in a dark one. This
  // theme of 365 Day & Night passes every other check. The contrast is computed apart
  const CENTER = 'Command center: text';
  const THEME = '365 01-January High Contrast Light';
  const json = output('information-json');
  const measured: Measure = { label: CENTER, color: 'commandCenter.foreground', on: ['titleBar.activeBackground', 'editor.background'], opacity: 60, minimum: 7, information: true };
  const forInformation: Rule = { ...rule(CENTER, measured), types: ['hc-light'] };
  const failure: Rule = { ...rule(CENTER, { ...measured, information: false }), types: ['hc-black'] };
  const shown: Check = { label: CENTER, value: 4.647197181804727, minimum: 7, status: 'fail', colors: ['#5E6873', '#DDEAF9'], information: true };
  const right = edit(json, (report) => {
    const theme = themeOf(report, THEME);
    theme.checks[indexOf(theme, CENTER)] = shown;
    (theme.summary ?? assert.fail()).information++;
  });

  test('it changes the count of informations, not the failures or the exit code', () => {
    const expected = expect(json, [forInformation, failure]);
    assert.ok(accepts(expected, json, right, false));
    assert.deepEqual(reportDifferences(expected, right), []);
    assert.deepEqual(themeOf(expected.report, THEME).summary, { checks: 297, failed: 0, missing: 0, information: 1, pairs: 148, confused: 0, ignored: 0 });
    assert.deepEqual([expected.exitCode, expected.report.summary], [0, { themes: 1, themesWithFailures: 0, failures: 0, unreadable: 0 }]);
    // No failure is listed, and only the line of the counts changes
    for (const format of ['text', 'markdown'] as const) {
      const written = output(`information-${format}`);
      assert.equal(expectedOutput(expected, format, written), written.replace('297 pass, 0 fail', '296 pass, 0 fail, 1 text that VS Code dims below the minimum (information)'));
    }
  });

  test('the theme type decides, when the rules say so', () => {
    const results = (name: string, rules: readonly Rule[]) => (JSON.parse(expectedOutput(expect(output(name), rules), 'json', output(name))) as Report).themes
      .filter(({ uiTheme }) => uiTheme.startsWith('hc')).map((theme) => {
        const check = checkOf(theme as ThemeReport & { checks: Check[] }, CENTER);
        return [theme.uiTheme, check.status, check.information];
      });
    assert.deepEqual(results('modern-ui-json', [forInformation, failure]), [['hc-black', 'fail', undefined], ['hc-light', 'fail', true]]);
    // White on black reaches 7:1 at 60%
    assert.deepEqual(results('oracle-json', [forInformation, failure]), [['hc-black', 'pass', undefined], ['hc-light', 'fail', true]]);
  });

  const errors: [string, (theme: ThemeReport & { checks: Check[] }, report: Report) => void, RegExp][] = [
    ['a failure', (theme, report) => {
      delete checkOf(theme, CENTER).information;
      Object.assign(theme.summary ?? assert.fail(), { information: 0, failed: 1 });
      Object.assign(report.summary, { themesWithFailures: 1, failures: 1 });
    }, /the check "Command center: text" is not what its rule gives/],
    ['counted as a failure too', (theme, report) => {
      (theme.summary ?? assert.fail()).failed = 1;
      Object.assign(report.summary, { themesWithFailures: 1, failures: 1 });
    }, /"summary" changes without a rule/],
    ['not counted', (theme) => { (theme.summary ?? assert.fail()).information = 0; }, /"summary" changes without a rule/],
    ['a result that passes', (theme) => {
      checkOf(theme, CENTER).status = 'pass';
      (theme.summary ?? assert.fail()).information = 0;
    }, /the check "Command center: text" is not what its rule gives/],
    ['a lower minimum', (theme) => {
      Object.assign(checkOf(theme, CENTER), { minimum: 4.5, status: 'pass' });
      (theme.summary ?? assert.fail()).information = 0;
    }, /the check "Command center: text" is not what its rule gives/],
    ['another result for information', (theme) => { checkOf(theme, 'Cursor').information = true; }, /the check "Cursor" changes without a rule/],
  ];
  for (const [error, change, message] of errors) {
    test(`refused: ${error}`, () => {
      const expected = expect(json, [forInformation, failure]);
      const wrong = edit(right, (report) => { change(themeOf(report, THEME), report); });
      for (const exact of [true, false]) assert.ok(!accepts(expected, json, wrong, exact));
      assert.match(reportDifferences(expected, wrong).join('\n'), message);
    });
  }

  test('refused: an information that no rule declares, or where the rule declares a failure', () => {
    const asFailure: Rule = { ...failure, types: ['hc-light'] };
    for (const rules of [[], [asFailure]]) assert.ok(!accepts(expect(json, rules), json, right, false));
    assert.equal(expect(json, [asFailure]).exitCode, 1);
  });
});

describe('a text of the reports changes on purpose, and is declared by itself', () => {
  // A contrast for information, which the reference never gives: its functions count it with the styles of WCAG 1.4.1
  const isAbout = (check: Check) => check.information === true && typeof check.minimum === 'number' && check.status === 'fail';
  const counted = (n: number) => `${String(n)} styles of WCAG 1.4.1 missing (information)`;
  const change: TextChange = {
    task: 'Test: contrasts for information', why: 'a contrast is not a style', about: isAbout,
    like: { value: null, minimum: 'italic', status: 'fail', information: true },
    text: (checks) => ({ before: counted(8), after: `${counted(7)}, ${String(checks.filter(isAbout).length)} contrast (information)` }),
  };
  // The focus indicator of Oracle Dark, which passed, is below the minimum of this rule, for information
  const expected = expect(oracle, [FOCUS]);
  // The functions of the reference, made from those of the sources, which have their own words for these results
  const published = Object.fromEntries(Object.entries({ text: textReport, markdown: markdownReport }).map(([name, write]) => [name, (report: Report) => write({
    ...report, themes: report.themes.map((theme) => (theme.checks ? { ...theme, checks: theme.checks.map((check) => (isAbout(check) ? { ...check, ...change.like } : check)) } : theme)),
  })])) as unknown as Writers;

  for (const format of ['text', 'markdown'] as const) {
    const written = output(`oracle-${format}`);
    test(`the ${format} report has the new text once, in the line of the theme`, () => {
      const counts = written.split('\n').find((line) => line.includes('263 checks: ')) ?? assert.fail();
      assert.ok(counts.includes('232 pass, 16 fail, 7 styles of WCAG 1.4.1 missing (information), 8 colors'));
      const wanted = expectedOutput(expected, format, written, { changes: [change] });
      const now = counts.replace('232 pass, 16 fail, 7 styles of WCAG 1.4.1 missing (information), 8 colors', '231 pass, 16 fail, 7 styles of WCAG 1.4.1 missing (information), 1 contrast (information), 8 colors');
      assert.equal(wanted, written.replace(counts, now));
      // With the functions of the reference too, which write these results as the change says
      assert.equal(expectedOutput(expected, format, written, { published, changes: [change] }), wanted);
      // It is needed: without it, the text is the one of the reference
      assert.equal(expectedOutput(expected, format, written, { sources: published, changes: [] }), written.replace(counts, counts.replace('232 pass', '231 pass').replace('7 styles', '8 styles')));
    });
    test(`the sources do not write such a result of the ${format} report for the control`, () => {
      // Sources that would write these results in another way, or fail on them: the control does not ask them
      const sources: Writers = Object.fromEntries(['text', 'markdown'].map((name) => [name, (report: Report) => {
        assert.ok(!report.themes.some((theme) => theme.checks?.some(isAbout)));
        return published[name as 'text' | 'markdown'](report);
      }])) as unknown as Writers;
      assert.equal(expectedOutput(expected, format, written, { sources, changes: [change] }), expectedOutput(expected, format, written, { changes: [change] }));
    });
    test(`refused: a change that does not fit the ${format} report`, () => {
      const wanted = (changes: readonly TextChange[], writers: object = {}) => expectedOutput(expected, format, written, { changes, ...writers });
      // A text that the reference does not write, or twice in the line, or in another line only
      for (const before of [counted(9), ' checks: 231 pass and', 'a', `${format === 'text' ? '' : '## '}Oracle Dark`]) {
        assert.throws(() => wanted([{ ...change, text: () => ({ before, after: 'x' }) }]), /Oracle Dark: the (text|markdown) report of .* does not write once what this change replaces \(a contrast is not a style\)/, before);
      }
      // A kind of result that the reference writes in another way: only --compare has its functions
      const like = { value: null, minimum: 'italic', status: 'pass', information: true } as const;
      assert.throws(() => wanted([{ ...change, like }], { published }), /does not write the results of a text change as the change says, at line/);
      // Nothing changes for a theme that has no such result, or for a report without a rule
      assert.equal(wanted([{ ...change, about: () => false }]), wanted([]));
      assert.equal(expectedOutput(expect(oracle, []), format, written, { changes: [change] }), written);
    });
  }

  test('a truncated Markdown report keeps the lines that fit its limit', () => {
    // The themes twice, so that the report is truncated
    const twice = edit(oracle, (report) => {
      report.themes.push(...structuredClone(report.themes));
      report.summary = { ...report.summary, themes: 8, themesWithFailures: 8, failures: 2 * report.summary.failures };
    });
    const written = markdownReport(JSON.parse(twice) as Report);
    assert.match(written, /\n\*\*Details truncated:\*\* this report is limited to 60,000 UTF-8 bytes/);
    const both = expect(twice, [FOCUS]);
    const longer = 'x'.repeat(2_000);
    const [short, long] = ['', longer].map((more) => expectedOutput(both, 'markdown', written, {
      changes: [{ ...change, text: () => ({ before: counted(8), after: counted(8) + more }) }],
    })) as [string, string];
    const end = written.split('\n').at(-2) ?? assert.fail();
    assert.ok(end.startsWith('**Details truncated:**'));
    const body = (text: string) => text.slice(0, text.lastIndexOf('\n**Details truncated:**'));
    // The same lines, with the longer text, and as many as fit: the next one would not
    const all = body(short).split(counted(8)).join(counted(8) + longer);
    assert.ok(long.endsWith(`${end}\n`) && Buffer.byteLength(long) <= 60_000 && all.startsWith(body(long)) && body(long).endsWith('\n'));
    const next = all.slice(body(long).length).split('\n')[0] ?? '';
    assert.ok(next !== '' && Buffer.byteLength(long) + Buffer.byteLength(next) + 1 > 60_000);
    // The text that the sources really write, for the texts that VS Code dims, is cut at the same place
    const real = expect(twice, RULES);
    const shown = expectedOutput(real, 'markdown', written);
    assert.ok(shown.includes('1 text that VS Code dims below the minimum (information)') && shown.includes('**Details truncated:**'));
    assert.equal(markdownReport(real.report), shown);
    // A shorter one would leave room for lines that the reference does not give
    assert.throws(() => expectedOutput(both, 'markdown', written, { changes: [{ ...change, text: () => ({ before: counted(8), after: '' }) }] }), /a shorter text in a truncated report/);
  });

  test('a change that is about no result is not used', () => {
    const never = { ...change, about: () => false };
    assert.deepEqual(unusedTextChanges([change, never], [expect(oracle, []), expected]), [never]);
    assert.deepEqual(unusedTextChanges([change], [expect(oracle, [CURSOR])]), [change]);
  });

  test('a text change already represented by the reference is not used', () => {
    const recorded = expect(`${JSON.stringify(expected.report, null, 2)}\n`, []);
    assert.deepEqual(unusedTextChanges([change], [recorded]), [change]);
  });
});

describe('the syntax contexts of general mode', async () => {
  // A theme of 365 Day & Night: rules of tokenColors and semanticTokenColors color its contexts
  const FILE = 'test/data/365/themes/365-01-hc-light-theme.json';
  const reference = output('information-json');
  const { stdout: sources } = await run(resolve(ROOT, 'src', 'cli.ts'), [FILE, '--json'], ROOT);
  // These sources include the changes since 0.2.2: those of 0.3.0, those of 0.4.0, and those since the current npm reference.
  const allRules = [...RULES, ...LEGACY_0_3_0_RULES, ...CURRENT_RULES];
  const syntax = expectedReport(reference, allRules, (name) => resolve(ROOT, name), SYNTAX_CHANGES);
  const differences = (json: string) => reportDifferences(syntax, json);
  const PART_5 = RULES.filter(({ task }) => task === 'Part 5, syntax contrasts (#68)');
  const theme = (report: Report) => {
    const [found] = report.themes;
    assert.ok(found?.checks && found.syntax && found.distinctions && found.achromatopsia);
    return { ...found, checks: found.checks, syntax: found.syntax, distinctions: found.distinctions, achromatopsia: found.achromatopsia };
  };

  test('the control computes what the sources give: the colors, origins and contexts', () => {
    assert.deepEqual(differences(sources), []);
    const written = theme(JSON.parse(sources) as Report);
    assert.deepEqual(new Set(written.syntax.map(({ origin }) => origin)), new Set(['tokenColors', 'semanticTokenColors', 'default']));
    // Each rule of part 5 for a light high contrast theme changes its check, and each syntax change is used
    const used = PART_5.filter(({ types }) => types?.includes('hc-light') ?? true);
    assert.deepEqual(used.map(({ before }) => before).sort(), ['keyword', 'function', 'string', 'number', 'class', 'comment', 'variable'].flatMap((name) => [`Token: ${name}`, `Notebook: token ${name} / cell`]).sort());
    for (const change of [...used, ...SYNTAX_CHANGES]) assert.ok(syntax.changed.has(change), 'task' in change ? change.task : '');
  });

  test('refused: the changes of the pairs, of achromatopsia or of the field syntax, without their declaration', () => {
    const T = '365 01-January High Contrast Light: ';
    const lines = (field: string) => [`${T}"${field}" changes without a rule`];
    // The pairs are counted in the summaries of the theme and of the report
    const summaries = [`${T}"summary" changes without a rule`, '"summary" changes without a rule'];
    const found = reportDifferences(expectedReport(reference, allRules, (name) => resolve(ROOT, name)), sources);
    assert.deepEqual(found.sort(), [...summaries, ...lines('distinctions'), ...lines('achromatopsia'), ...lines('syntax')].sort());
    for (const left of SYNTAX_CHANGES) {
      const fewer = reportDifferences(expectedReport(reference, allRules, (name) => resolve(ROOT, name), SYNTAX_CHANGES.filter((change) => change !== left)), sources);
      const expected = left.changes === 'pairs' ? [...summaries, ...lines('distinctions')] : lines(left.changes);
      assert.deepEqual(fewer.sort(), expected.sort(), left.changes);
    }
  });

  test('refused: the contrasts of the syntax, without their rules', () => {
    const found = reportDifferences(expectedReport(reference, allRules.filter((rule) => !PART_5.includes(rule)), (name) => resolve(ROOT, name), SYNTAX_CHANGES), sources);
    assert.ok(found.length > 0);
    for (const line of found) assert.match(line, /^365 01-January High Contrast Light: the check "(Token: \w+|Notebook: token \w+ \/ cell)" changes without a rule: /);
  });

  test('the control and the sources give each context the same color and rule, also when two selectors of a rule tie', () => {
    const folder = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-control-'));
    try {
      // Both selectors score the same on the scope probed for a class; the report names the later one by convention.
      const tie = join(folder, 'tie.json');
      writeFileSync(tie, JSON.stringify({ type: 'light', semanticHighlighting: true, colors: { 'editor.background': '#ffffff', 'editor.foreground': '#333333' }, tokenColors: [{ scope: 'entity.name.type, (entity.name.type)', settings: { foreground: '#267f99' } }] }));
      const files: [string, UiTheme][] = [[tie, 'vs'], ...['definition', 'python', 'low'].map((name): [string, UiTheme] => [resolve(ROOT, `test/data/syntax/themes/${name}.json`), 'vs-dark']), [resolve(ROOT, 'test/data/syntax/themes/semantic.json'), 'vs']];
      for (const [file, uiTheme] of files) {
        const [found] = auditPaths([file], { version: 'test' }).themes;
        assert.deepEqual(found?.syntax, syntaxField(loadTheme(file), uiTheme), file);
      }
      const [found] = auditPaths([tie], { version: 'test' }).themes;
      assert.deepEqual(new Set(found?.syntax?.flatMap(({ semantic, selector }) => (semantic?.startsWith('class') ? [selector] : []))), new Set(['(entity.name.type)']));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  test('a provenance marker cannot turn the editor text color into an unrelated rule', () => {
    const loaded = loadTheme(resolve(ROOT, FILE));
    const found = syntaxField({ ...loaded, semanticHighlighting: false,
      colors: { ...loaded.colors, 'editor.foreground': '#00000101' },
      tokenColors: [{ scope: 'unrelated', settings: { foreground: '#123456' } }], semanticTokenColors: [],
    }, 'vs-dark');
    assert.ok(found.length > 0);
    for (const context of found) {
      assert.deepEqual([context.color, context.origin, context.selector], ['#00000101', 'default', undefined]);
    }
  });

  test('the control keeps a parenthesized semantic fallback selector whole, for a string or an array', () => {
    const loaded = loadTheme(resolve(ROOT, FILE));
    const selector = '(entity.name.function, support.function)';
    for (const scope of [selector, [selector], `unrelated, ${selector}`, ['unrelated', selector]]) {
      const found = syntaxField({ ...loaded, semanticHighlighting: true,
        colors: { 'editor.background': '#101010', 'editor.foreground': '#EEEEEE' },
        tokenColors: [{ scope, settings: { foreground: '#FF0000' } }], semanticTokenColors: [],
      }, 'vs-dark').filter(({ semantic }) => semantic === 'function' || semantic?.startsWith('function.'));
      assert.ok(found.length > 0);
      for (const context of found) assert.deepEqual([context.color, context.origin, context.selector], ['#FF0000', 'tokenColors', selector]);
    }
  });

  test('the control preserves whether a semantic fallback color belongs to the original color index', () => {
    const loaded = loadTheme(resolve(ROOT, FILE));
    // TextMate ignores this invalid color, while semantic scope resolution reads it as black. It is only kept when
    // another rule puts black in the theme's color index; marking rules must not change either case.
    for (const indexed of [false, true]) {
      const found = syntaxField({ ...loaded, semanticHighlighting: true,
        colors: { 'editor.background': '#101010', 'editor.foreground': '#EEEEEE' },
        tokenColors: [
          { scope: 'entity.name.type', settings: { foreground: '#GG0000' } },
          ...(indexed ? [{ scope: 'unrelated', settings: { foreground: '#000000' } }] : []),
        ], semanticTokenColors: [],
      }, 'vs-dark').filter(({ semantic }) => semantic === 'class' || semantic?.startsWith('class.'));
      assert.ok(found.length > 0);
      const expected = indexed ? ['#000000', 'tokenColors', 'entity.name.type'] : ['#EEEEEE', 'default', undefined];
      for (const context of found) assert.deepEqual([context.color, context.origin, context.selector], expected);
    }
  });

  const ERRORS: [string, (written: ReturnType<typeof theme>) => void][] = [
    ['another context for a check', (written) => { (written.checks.find(({ context }) => context) ?? assert.fail()).context = { language: 'python', role: 'declaration' }; }],
    ['a check without its context', (written) => { delete (written.checks.find(({ context }) => context) ?? assert.fail()).context; }],
    ['a check with the ratio of another context', (written) => { const found = written.checks.find(({ context }) => context) ?? assert.fail(); found.value = (found.value ?? 0) + 0.01; }],
    ['a pair with other contexts', (written) => { const found = written.distinctions.find(({ contexts }) => contexts) ?? assert.fail(); const [x, y] = found.contexts ?? assert.fail(); found.contexts = [y, x]; }],
    ['a pair without its contexts', (written) => { delete (written.distinctions.find(({ contexts }) => contexts) ?? assert.fail()).contexts; }],
    ['a pair of contexts with another difference', (written) => { const found = written.distinctions.find(({ contexts }) => contexts) ?? assert.fail(); found.deltaE2000 += 0.5; }],
    ['achromatopsia with other contexts', (written) => { const found = written.achromatopsia.find(({ contexts }) => contexts) ?? assert.fail(); found.contexts = [found.contexts?.[0] ?? assert.fail(), { language: 'go', role: 'reference' }]; }],
    ['a context with another color', (written) => { (written.syntax.find(({ origin }) => origin === 'tokenColors') ?? assert.fail()).color = '#000000'; }],
    ['a context with another origin', (written) => { (written.syntax.find(({ origin }) => origin === 'semanticTokenColors') ?? assert.fail()).origin = 'tokenColors'; }],
    ['a context with another selector', (written) => { (written.syntax.find(({ selector }) => selector !== undefined) ?? assert.fail()).selector = 'source'; }],
    ['a context without its selector', (written) => { delete (written.syntax.find(({ selector }) => selector !== undefined) ?? assert.fail()).selector; }],
    ['a context left out', (written) => { written.syntax.pop(); }],
    ['two contexts in another order', (written) => { const [first, second] = written.syntax; written.syntax.splice(0, 2, second ?? assert.fail(), first ?? assert.fail()); }],
  ];
  for (const [name, error] of ERRORS) {
    test(`refused: ${name}`, () => {
      const changed = JSON.parse(sources) as Report;
      error(theme(changed));
      const json = `${JSON.stringify(changed, null, 2)}\n`;
      assert.notEqual(json, sources);
      assert.ok(differences(json).length > 0);
      assert.ok(!accepts(syntax, reference, json, false));
    });
  }
});

test('the control refuses what it cannot compare', () => {
  assert.throws(() => expect(oracle, [CURSOR, { ...rule('Cursor', null), types: ['vs', 'vs-dark'] }]), /two rules change "Cursor" in vs-dark themes/);
  assert.throws(() => expect(oracle, [rule('Cursor', { ...(CURSOR.after ?? assert.fail()), label: 'Line numbers' })]), /the same label to two checks of a vs-dark theme/);
  assert.throws(() => expect(output('oracle-json-strict'), []), /the reports of strict mode do not change/);
  assert.throws(() => expect(edit(oracle, (report) => { (themeOf(report, 'Oracle Dark').summary ?? assert.fail()).failed--; }), []), /does not count the results of a theme/);
  assert.throws(() => expect(edit(oracle, (report) => { report.summary.failures--; }), []), /does not count the failures/);
  // The text and Markdown reports must still be written as the reference writes them, for the same results
  for (const format of ['text', 'markdown', 'json'] as const) {
    const written = output(`oracle-${format}`);
    assert.equal(expectedOutput(expect(oracle, []), format, written), written);
    assert.throws(() => expectedOutput(expect(oracle, TEST_RULES), format, written.replace('Oracle Dark', 'Oracle Dusk')), new RegExp(`for the same results, the ${format} report is not the one that`));
  }
});
