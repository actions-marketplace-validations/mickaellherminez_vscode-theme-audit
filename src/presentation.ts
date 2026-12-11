// What the text and Markdown reports share: how a measure is written next to its minimum, the counts they derive
// from the checks and pairs of a theme, the grouping of the pairs under the minimum, and the escaping of untrusted
// text in Markdown. Internal: src/index.ts does not export it, and the JSON report does not use it.

import type { Check, Distinction } from './audit.ts';
import type { Report } from './report.ts';

/** The most decimals a measure gets to show its side of the minimum; past it, the shortest exact form of the number. */
const MAX_DECIMALS = 6;

/**
 * A measure as the reports write it: `decimals` digits after the point (2 for a contrast ratio, 1 for a color
 * difference), or the fewest more that keep it on the side of its minimum where the unrounded value is, the one that
 * decides its status. Against 4.5, 4.4993977 is written 4.499, not 4.50; 2.39285 against 3 stays 2.39.
 */
export function formatMeasure(value: number, minimum: number, decimals: number): string {
  const below = value < minimum;
  for (let digits = decimals; digits <= MAX_DECIMALS; digits++) {
    const shown = value.toFixed(digits);
    if ((Number(shown) < minimum) === below) return shown;
  }
  return String(value);
}

/** A check that the reports list: a failure, or one that the configuration ignores but that would fail without it. */
export function wouldFail(check: Check, strict: boolean): boolean {
  return check.information !== true && (check.status === 'fail' || (strict && check.status === 'missing'));
}

/** The checks of a theme in exclusive groups, whose sum is `total`. */
export interface CheckCounts {
  total: number;
  /** Status `pass`, including a style that is there and a check whose exception is no longer needed. */
  passed: number;
  /** Failures: `summary.failed` of the JSON report. */
  failed: number;
  /** Strict mode: the failures due to a color that the theme does not set (included in `failed`). */
  notSet: number;
  /** Checks that would fail, but that the configuration ignores. */
  ignored: number;
  /**
   * Checks for information that do not pass, outside strict mode (`summary.information`): the styles of WCAG 1.4.1 and the
   * texts that VS Code dims.
   */
  information: number;
  /** Among them, the contrasts: texts that VS Code dims, below their minimum. */
  dimmed: number;
  /**
   * Outside strict mode: colors not resolved within the scope of the audit (`summary.missing`): neither the theme,
   * nor the defaults of VS Code, nor the colors of the extension give one.
   */
  notShown: number;
}

export function checkCounts(checks: readonly Check[], strict: boolean): CheckCounts {
  const counts: CheckCounts = { total: checks.length, passed: 0, failed: 0, notSet: 0, ignored: 0, information: 0, dimmed: 0, notShown: 0 };
  for (const check of checks) {
    if (check.status === 'pass') counts.passed++;
    else if (check.information === true) {
      counts.information++;
      if (typeof check.minimum === 'number') counts.dimmed++;
    }
    else if (check.status === 'missing' && !strict) counts.notShown++;
    else if (check.ignored !== undefined) counts.ignored++;
    else {
      counts.failed++;
      if (check.status === 'missing') counts.notSet++;
    }
  }
  return counts;
}

/**
 * The pairs of colors to tell apart, in exclusive groups whose sum is `pairs`, and their results in each vision. A
 * pair is measured in the 4 visions when both of its colors exist; otherwise it has no result at all.
 */
export interface PairCounts {
  /** Every pair to tell apart (`DISTINCT_PAIRS`). */
  pairs: number;
  /** Measured, and at least the minimum in every vision. */
  distinct: number;
  /** Under the minimum in at least one vision that no exception covers. */
  confused: number;
  /** Under the minimum only in visions that the configuration ignores. */
  ignored: number;
  /** Not measured: one of its colors is missing. */
  notMeasured: number;
  /** Pair–vision results: `summary.pairs` of the JSON report. */
  results: number;
  /** Pair–vision results under the minimum, without exception: `summary.confused`. */
  under: number;
  /** Pair–vision results under the minimum that the configuration ignores. */
  ignoredResults: number;
}

export function pairCounts(distinctions: readonly Distinction[], pairs: number): PairCounts {
  const measured = new Set<string>();
  const confused = new Set<string>();
  const ignored = new Set<string>();
  let under = 0;
  let ignoredResults = 0;
  for (const result of distinctions) {
    const key = result.pair.join('\n');
    measured.add(key);
    if (result.status !== 'fail') continue;
    if (result.ignored === undefined) {
      under++;
      confused.add(key);
    } else {
      ignoredResults++;
      ignored.add(key);
    }
  }
  for (const key of confused) ignored.delete(key);
  return {
    pairs,
    distinct: measured.size - confused.size - ignored.size,
    confused: confused.size,
    ignored: ignored.size,
    notMeasured: pairs - measured.size,
    results: distinctions.length,
    under,
    ignoredResults,
  };
}

/**
 * The results under the minimum, one group per pair with each vision where it falls under, in the order of the
 * report; the visions that the configuration ignores form a group of their own.
 */
export function pairGroups(distinctions: readonly Distinction[]): Distinction[][] {
  const groups = new Map<string, Distinction[]>();
  for (const result of distinctions) {
    if (result.status !== 'fail') continue;
    const key = JSON.stringify([result.pair, result.ignored !== undefined]);
    const group = groups.get(key);
    if (group) group.push(result);
    else groups.set(key, [result]);
  }
  return [...groups.values()];
}

const count = (n: number, one: string, many = `${one}s`) => `${String(n)} ${n === 1 ? one : many}`;

/** The checks of a theme, every group with its number: `263 checks: 232 pass, 16 fail, …`. */
export function checkSummary(counts: CheckCounts): string {
  const notSet = counts.notSet > 0 ? ` (${count(counts.notSet, 'color')} that the theme does not set)` : '';
  const parts = [`${String(counts.passed)} pass`, `${String(counts.failed)} fail${notSet}`];
  if (counts.ignored > 0) parts.push(`${String(counts.ignored)} ignored by the configuration`);
  if (counts.information > counts.dimmed) parts.push(`${count(counts.information - counts.dimmed, 'style')} of WCAG 1.4.1 missing (information)`);
  if (counts.dimmed > 0) parts.push(`${count(counts.dimmed, 'text')} that VS Code dims below the minimum (information)`);
  if (counts.notShown > 0) parts.push(`${count(counts.notShown, 'color')} not resolved within the scope of the audit (information)`);
  return `${count(counts.total, 'check')}: ${parts.join(', ')}`;
}

/** The pairs of colors of a theme: `37 pairs to tell apart: 16 distinct in every vision, …; 84 of 148 …`. */
export function pairSummary(counts: PairCounts, minimum: number): string {
  const parts: string[] = [];
  if (counts.pairs > counts.notMeasured) {
    parts.push(`${String(counts.distinct)} distinct in every vision`, `${String(counts.confused)} confused in at least one vision`);
  }
  if (counts.ignored > 0) parts.push(`${String(counts.ignored)} ignored by the configuration`);
  if (counts.notMeasured > 0) parts.push(`${String(counts.notMeasured)} not measured because a color is missing`);
  let text = `${count(counts.pairs, 'pair')} to tell apart: ${parts.join(', ')}`;
  if (counts.results > 0) {
    text += `; ${String(counts.under)} of ${count(counts.results, 'pair–vision result')} under ΔE2000 ${String(minimum)}`;
    if (counts.ignoredResults > 0) text += ` (${String(counts.ignoredResults)} more ignored)`;
  }
  return text;
}

/** The syntax colors seen without color, for information. */
export function achromatopsiaSummary(achromatopsia: readonly { deltaE2000: number }[], minimum: number): string {
  if (achromatopsia.length === 0) return 'Achromatopsia: no syntax pair measured (information)';
  const under = achromatopsia.filter((pair) => pair.deltaE2000 < minimum).length;
  return `Achromatopsia: ${String(under)} of ${count(achromatopsia.length, 'syntax pair')} under ${String(minimum)} (information)`;
}

/**
 * What the failures of a report are made of, for its last line: failed checks, pair–vision results under the
 * minimum, and the variety failures between the themes of an extension, which no theme counts as its own.
 */
export function failureParts(report: Report): string[] {
  let failed = 0;
  let under = 0;
  for (const theme of report.themes) {
    failed += theme.summary?.failed ?? 0;
    under += theme.summary?.confused ?? 0;
  }
  const variety = report.variety.reduce((sum, result) => sum + result.failures.length, 0);
  const parts: string[] = [];
  if (failed > 0) parts.push(count(failed, 'failed check'));
  if (under > 0) parts.push(`${count(under, 'pair–vision result')} under the minimum`);
  if (variety > 0) parts.push(`${count(variety, 'variety failure')} between themes, not counted in the themes with failures`);
  return parts;
}

/**
 * Untrusted text stays text in Markdown, HTML and table cells. A zero-width space after @ also prevents a PR
 * comment from notifying a person or team named by a theme, warning or exception reason.
 */
export function markdownText(value: string): string {
  return Array.from(value, (character) => {
    const code = character.codePointAt(0) ?? 0;
    if (character === '\n' || character === '\r' || character === ' ' || character === ' ') return ' ↵ ';
    if (character === '\t') return ' ';
    if (code < 32 || code === 127) return '�';
    if (character === '@') return '&#64;​';
    // Encoding ASCII punctuation prevents links, images, HTML, code spans and table delimiters from appearing.
    if ((code >= 33 && code <= 47) || (code >= 58 && code <= 64) || (code >= 91 && code <= 96) || (code >= 123 && code <= 126)) {
      return `&#${String(code)};`;
    }
    return character;
  }).join('');
}
