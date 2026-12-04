// The automatic control of general mode (test/golden-control.ts), with rules written for these tests only: none of them
// is about VS Code, except the text that the terminal corrects. The outputs that it must accept are written by hand from
// those of the reference, with colors that the theme files give, or that VS Code showed, and contrasts computed apart,
// so that the control does not prove itself.

import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';

import type { Check } from '../src/audit.ts';
import { markdownReport } from '../src/markdown.ts';
import { textReport } from '../src/report.ts';
import type { Report, ThemeReport } from '../src/report.ts';
import { expectedOutput, expectedReport, reportDifferences, unusedRules } from './golden-control.ts';
import type { Expected, Writers } from './golden-control.ts';
import type { Measure, Rule } from './golden-rules.ts';
import { ROOT, compareOutput, readManifest, storedText } from './golden.ts';

const manifest = readManifest();

/** What the reference wrote on stdout for a scenario. */
function output(name: string): string {
  const entry = manifest.scenarios[name];
  assert.ok(entry, name);
  return storedText(entry.stdout);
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
      const wanted = (writers: { sources: Writers; published?: Writers }) => expectedOutput(expected, format, output(`oracle-${format}`), writers);
      assert.notEqual(wanted({ sources: wrong, published }), actual);
      assert.equal(wanted({ sources: wrong, published }), published[format](expected.report));
      // Without them, as in the golden tests, the change is on both sides: only --compare has these functions
      assert.equal(wanted({ sources: wrong }), actual);
    }
  });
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
