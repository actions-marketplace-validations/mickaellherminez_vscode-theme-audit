// What the text and Markdown reports derive from an audit: measures written on the side of their minimum, checks and
// pairs counted in exclusive groups that match the JSON report, and the failures of a report.

import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { DISTINCT_PAIRS, isFailure, varietyFailures } from '../src/audit.ts';
import type { Check, Distinction, Variety } from '../src/audit.ts';
import { CONFIG_FILE } from '../src/config.ts';
import { markdownReport } from '../src/markdown.ts';
import { checkCounts, checkSummary, failureParts, formatMeasure, pairCounts, pairGroups } from '../src/presentation.ts';
import { auditPaths, textReport } from '../src/report.ts';
import type { Report } from '../src/report.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-presentation-'));
after(() => { rmSync(temp, { recursive: true, force: true }); });

const audit = (paths: string[], strict = false): Report => auditPaths(paths, { version: 'test', cwd: ROOT, strict });

describe('a measure is written on the side of its minimum', () => {
  test('with the usual decimals when they are enough', () => {
    assert.equal(formatMeasure(2.39285, 3, 2), '2.39');
    assert.equal(formatMeasure(4.317608886674965, 4.5, 2), '4.32');
    assert.equal(formatMeasure(0, 7, 1), '0.0');
    assert.equal(formatMeasure(12.36, 7, 1), '12.4');
  });

  test('with the fewest more decimals when rounding reaches the minimum', () => {
    // Values of real themes: rounded to the usual decimals, they read as their minimum, yet they fail
    assert.equal(formatMeasure(4.4993977, 4.5, 2), '4.499');
    assert.equal(formatMeasure(2.9999018092082452, 3, 2), '2.9999');
    assert.equal(formatMeasure(1.247864275956813, 1.25, 2), '1.248');
    assert.equal(formatMeasure(6.952183545401877, 7, 1), '6.95');
  });

  test('against a configured minimum with several decimals', () => {
    assert.equal(formatMeasure(4.5664, 4.567, 2), '4.566');
    assert.equal(formatMeasure(4.56699, 4.567, 2), '4.56699');
    assert.equal(formatMeasure(10.25, 10.3, 1), '10.25');
  });

  test('also for a value that passes close to its minimum', () => {
    assert.equal(formatMeasure(4.5, 4.5, 2), '4.50');
    assert.equal(formatMeasure(1.2346, 1.2345, 2), '1.235');
    assert.equal(formatMeasure(7, 7, 1), '7.0');
  });

  test('exactly, when 6 decimals are not enough', () => {
    assert.equal(formatMeasure(4.4999999999, 4.5, 2), '4.4999999999');
  });

  test('never on the other side, for values around common minimums', () => {
    for (const minimum of [1.2, 1.25, 1.35, 2, 3, 4.5, 7, 4.567]) {
      for (let step = -2000; step <= 2000; step++) {
        const value = minimum + step / 1e6;
        const shown = Number(formatMeasure(value, minimum, 2));
        assert.equal(shown < minimum, value < minimum, `${String(value)} against ${String(minimum)}`);
      }
    }
  });
});

const check = (status: Check['status'], extra: Partial<Check> = {}): Check => ({ label: 'x', value: null, minimum: 4.5, status, ...extra });

describe('the checks of a theme fall in exclusive groups', () => {
  const checks = [
    check('pass'),
    check('pass', { ignored: 'no longer needed' }),
    check('pass', { information: true, minimum: 'italic' }),
    check('fail'),
    check('fail', { ignored: 'on purpose' }),
    check('fail', { information: true, minimum: 'bold' }),
    check('fail', { information: true, minimum: 7, value: 3.95 }),
    check('fail', { information: true, minimum: 7, value: 5.74, ignored: 'not needed' }),
    check('pass', { information: true, minimum: 7, value: 7.2 }),
    check('missing'),
    check('missing', { ignored: 'not shown' }),
  ];

  test('in general mode, a missing color is information', () => {
    assert.deepEqual(checkCounts(checks, false), { total: 11, passed: 4, failed: 1, notSet: 0, ignored: 1, information: 3, dimmed: 2, notShown: 2 });
  });

  test('in strict mode, a missing color is a failure, or ignored', () => {
    assert.deepEqual(checkCounts(checks, true), { total: 11, passed: 4, failed: 2, notSet: 1, ignored: 2, information: 3, dimmed: 2, notShown: 0 });
  });

  test('the styles and the texts that VS Code dims are counted apart, and only when there are some', () => {
    const summary = (styles: number, dimmed: number) => checkSummary(checkCounts([
      check('pass'), ...Array.from({ length: styles }, () => check('fail', { information: true, minimum: 'bold' })),
      ...Array.from({ length: dimmed }, () => check('fail', { information: true, minimum: 7, value: 5 })),
    ], false));
    assert.equal(summary(0, 0), '1 check: 1 pass, 0 fail');
    assert.equal(summary(1, 0), '2 checks: 1 pass, 0 fail, 1 style of WCAG 1.4.1 missing (information)');
    assert.equal(summary(0, 1), '2 checks: 1 pass, 0 fail, 1 text that VS Code dims below the minimum (information)');
    assert.equal(summary(7, 2), '10 checks: 1 pass, 0 fail, 7 styles of WCAG 1.4.1 missing (information), 2 texts that VS Code dims below the minimum (information)');
  });

  test('that add up to every check, and match the JSON report, in both modes', () => {
    const folder = join(temp, 'configured');
    cpSync(join(ROOT, 'test/data/oracle-extension'), folder, { recursive: true });
    writeFileSync(join(folder, CONFIG_FILE), JSON.stringify({ ignore: [
      { check: 'Line numbers', reason: 'Dimmed on purpose' },
      { check: 'Cursor', reason: 'Passes already' },
      { pair: ['keyword', 'function'], view: 'tritan', reason: 'Different styles' },
    ] }));
    for (const strict of [false, true]) {
      for (const theme of audit([folder], strict).themes) {
        const { summary, checks: all = [], distinctions = [] } = theme;
        assert.ok(summary);
        const counts = checkCounts(all, strict);
        const pairs = pairCounts(distinctions, DISTINCT_PAIRS.length);
        assert.equal(counts.passed + counts.failed + counts.ignored + counts.information + counts.notShown, summary.checks);
        assert.equal(counts.passed, all.filter((c) => c.status === 'pass').length);
        assert.equal(counts.failed, summary.failed);
        assert.equal(counts.failed, all.filter((c) => isFailure(c, strict)).length);
        assert.equal(counts.information, summary.information);
        assert.equal(counts.dimmed, strict ? 0 : { 'vs': 0, 'vs-dark': 0, 'hc-black': 1, 'hc-light': 2 }[theme.uiTheme]);
        assert.equal(counts.notShown, summary.missing);
        assert.equal(counts.ignored + pairs.ignoredResults, summary.ignored);
        assert.equal(pairs.results, summary.pairs);
        assert.equal(pairs.under, summary.confused);
        assert.equal(pairs.distinct + pairs.confused + pairs.ignored + pairs.notMeasured, DISTINCT_PAIRS.length);
        assert.equal(pairs.results, (DISTINCT_PAIRS.length - pairs.notMeasured) * 4);
      }
    }
  });
});

const result = (pair: [string, string], view: Distinction['view'], status: Distinction['status'], ignored?: string): Distinction => ({
  view, pair, deltaE2000: status === 'pass' ? 20 : 3, model: null, cie76: 0, colors: ['#000000', '#FFFFFF'], status,
  ...(ignored === undefined ? {} : { ignored }),
});
const views = ['normal', 'protan', 'deutan', 'tritan'] as const;
const pair = (name: [string, string], failing: Partial<Record<Distinction['view'], string | true>>) =>
  views.map((view) => {
    const fails = failing[view];
    return result(name, view, fails === undefined ? 'pass' : 'fail', typeof fails === 'string' ? fails : undefined);
  });

describe('the pairs of colors are counted once, and their results once per vision', () => {
  const distinctions = [
    ...pair(['a', 'b'], {}),
    ...pair(['a', 'c'], { normal: true, protan: true }),
    ...pair(['a', 'd'], { tritan: 'styles differ' }),
    ...pair(['b', 'c'], { protan: true, tritan: 'styles differ' }),
  ];

  test('a pair is confused when a vision that no exception covers is under the minimum', () => {
    assert.deepEqual(pairCounts(distinctions, 5), {
      pairs: 5, distinct: 1, confused: 2, ignored: 1, notMeasured: 1, results: 16, under: 3, ignoredResults: 2,
    });
  });

  test('a pair with one failure left and one vision ignored stays confused, once, with its ignored result apart', () => {
    // normal: pass, protan: fail, deutan: fail but ignored, tritan: pass
    const mixed = pair(['keyword', 'function'], { protan: true, deutan: 'bold keywords' });
    assert.deepEqual(pairCounts(mixed, 1), {
      pairs: 1, distinct: 0, confused: 1, ignored: 0, notMeasured: 0, results: 4, under: 1, ignoredResults: 1,
    });
    assert.deepEqual(pairGroups(mixed).map((group) => [group.map((r) => r.view), group[0]?.ignored]), [[['protan'], undefined], [['deutan'], 'bold keywords']]);
    // Every vision where it fails is ignored: the pair is ignored, not confused
    const covered = pair(['keyword', 'function'], { protan: 'bold keywords', deutan: 'bold keywords' });
    assert.deepEqual(pairCounts(covered, 1), {
      pairs: 1, distinct: 0, confused: 0, ignored: 1, notMeasured: 0, results: 4, under: 0, ignoredResults: 2,
    });
    // Pairs and pair–vision results each add up, with no pair or result counted twice
    for (const results of [mixed, covered]) {
      const counts = pairCounts(results, 1);
      assert.equal(counts.distinct + counts.confused + counts.ignored + counts.notMeasured, counts.pairs);
      assert.equal(results.filter((r) => r.status === 'pass').length + counts.under + counts.ignoredResults, counts.results);
    }
  });

  test('a pair that is not measured is neither distinct nor confused', () => {
    assert.deepEqual(pairCounts([], DISTINCT_PAIRS.length), {
      pairs: 37, distinct: 0, confused: 0, ignored: 0, notMeasured: 37, results: 0, under: 0, ignoredResults: 0,
    });
  });

  test('the visions that an exception covers form a group of their own', () => {
    assert.deepEqual(pairGroups(distinctions).map((group) => [group[0]?.pair.join(' / '), group.map((r) => r.view), group[0]?.ignored]),
      [['a / c', ['normal', 'protan'], undefined], ['a / d', ['tritan'], 'styles differ'], ['b / c', ['protan'], undefined], ['b / c', ['tritan'], 'styles differ']]);
  });
});

describe('the reports write what they count', () => {
  test('a value under its minimum is never written as the minimum', () => {
    const report = audit(['test/data/oracle-extension/themes/dark.json']);
    const theme = report.themes[0];
    const line = theme?.checks?.find((c) => c.label === 'Line numbers');
    const confused = theme?.distinctions?.find((d) => d.status === 'fail' && d.view === 'normal');
    assert.ok(line && confused);
    line.value = 4.4993977;
    confused.deltaE2000 = 6.952;
    const text = textReport(report);
    assert.match(text, /\n {2}FAIL {5}Line numbers: #858585 on #1B2230 {2}4\.499 < 4\.5\n/);
    assert.match(text, /: ΔE2000 under 7: normal 6\.95, /);
    const markdown = markdownReport(report);
    assert.match(markdown, /\| FAIL \| Line numbers \| .* \| 4\.499 \| 4&#46;5 \| — \|/);
    assert.match(markdown, /normal&#58; 6&#46;95/);
  });

  test('a strict audit counts the colors that the theme does not set as failures, and the pairs it cannot measure', () => {
    const report = audit(['test/data/oracle-extension/themes/dark.json'], true);
    const text = textReport(report);
    assert.match(text, /\n {2}228 checks: 12 pass, 216 fail \(205 colors that the theme does not set\)\n/);
    assert.match(text, /\n {2}37 pairs to tell apart: 37 not measured because a color is missing\n {2}Achromatopsia: no syntax pair measured \(information\)\n/);
    assert.doesNotMatch(text, /not resolved within the scope/);
    assert.doesNotMatch(markdownReport(report), /not resolved within the scope/);
  });

  test('variety failures count in the failures, not in the themes with failures', () => {
    const variety: Variety = {
      uiTheme: 'vs-dark', themes: ['one', 'two'], maxPerFamily: 3, missing: [],
      families: { 'editor.background': {}, 'activityBarBadge.background': {} },
      measures: [{ measure: 'syntax', threshold: 18, pairs: [{ themes: ['one', 'two'], deltaE: 17.96 }], meanDeltaE2000: 0, colorBlindness: null }],
    };
    assert.deepEqual(varietyFailures(variety), ['syntax: one / two 17.96 < 18']);
    const report: Report = {
      format: 1, tool: { name: 'vscode-theme-audit', version: 'test' }, vscode: { version: '1.147.0', commit: '0'.repeat(40) }, strict: true,
      minimumDeltaE2000: 7, warnings: [], themes: [], variety: [{ folder: 'themes', ...variety, failures: varietyFailures(variety) }],
      summary: { themes: 0, themesWithFailures: 0, failures: 1, unreadable: 0 },
    };
    assert.deepEqual(failureParts(report), ['1 variety failure between themes, not counted in the themes with failures']);
    assert.match(textReport(report), /\n0 themes: 0 with failures, 1 failure \(1 variety failure between themes, not counted in the themes with failures\)\n$/);
    assert.match(markdownReport(report), /\nFailures: 1 variety failure between themes, not counted in the themes with failures\.\n/);
  });
});
