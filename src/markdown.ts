// A bounded GitHub Markdown report for job summaries and pull request comments. JSON keeps every result.

import { DISTINCT_PAIRS } from './audit.ts';
import type { Check, Distinction } from './audit.ts';
import { achromatopsiaSummary, checkCounts, checkSummary, failureParts, formatMeasure, markdownText as text, pairCounts, pairGroups, pairSummary, wouldFail } from './presentation.ts';
import { exitCode } from './report.ts';
import type { Report, ThemeReport } from './report.ts';

const MAX_BYTES = 60_000;
const TRUNCATED = '\n**Details truncated:** this report is limited to 60,000 UTF-8 bytes. The totals above cover the complete audit. Use `--json` or `--format json` for every result.\n';

function* checkLines(checks: readonly Check[], strict: boolean): Generator<string> {
  const failures = checks.filter((check) => wouldFail(check, strict));
  if (failures.length === 0) return;
  yield '';
  yield '### Checks';
  yield '';
  yield '| Result | Check | Colors | Measured | Minimum | Reason |';
  yield '| --- | --- | --- | --- | --- | --- |';
  for (const check of failures) {
    const status = check.ignored === undefined ? (check.status === 'missing' ? 'MISSING' : 'FAIL') : 'IGNORED';
    yield `| ${status} | ${text(check.label)} | ${text(check.colors?.join(' on ') ?? '—')} | ${check.value === null || typeof check.minimum !== 'number' ? '—' : formatMeasure(check.value, check.minimum, 2)} | ${text(String(check.minimum))} | ${check.ignored === undefined ? '—' : text(check.ignored)} |`;
  }
}

function* pairLines(pairs: readonly Distinction[], minimum: number): Generator<string> {
  const groups = pairGroups(pairs);
  if (groups.length === 0) return;
  yield '';
  yield '### Color distinctions';
  yield '';
  yield `CIEDE2000 minimum: ${String(minimum)}. Each pair lists the visions where it falls below the minimum.`;
  yield '';
  yield '| Result | Pair | Colors | Visions: ΔE2000 (model) | Reason |';
  yield '| --- | --- | --- | --- | --- |';
  for (const group of groups) {
    const first = group[0];
    if (!first) continue;
    const status = first.ignored === undefined ? 'CONFUSED' : 'IGNORED';
    const visions = group.map((pair) => `${pair.view}: ${formatMeasure(pair.deltaE2000, minimum, 1)}${pair.model ? ` (${pair.model})` : ''}`).join('; ');
    const reasons = [...new Set(group.flatMap((pair) => pair.ignored === undefined ? [] : [pair.ignored]))];
    yield `| ${status} | ${text(first.pair.join(' / '))} | ${text(first.colors.join(' / '))} | ${text(visions)} | ${reasons.length === 0 ? '—' : text(reasons.join('; '))} |`;
  }
}

function* themeLines(theme: ThemeReport, report: Report): Generator<string> {
  yield '';
  yield `## ${text(theme.label)} (${text(theme.uiTheme)})`;
  yield '';
  yield `File: ${text(theme.file)}`;
  for (const warning of theme.warnings) yield `- **WARNING:** ${text(warning)}`;
  if (theme.config !== undefined) {
    yield '';
    yield `Configuration: ${text(theme.config)}`;
    if (theme.thresholds) {
      const limits = theme.thresholds;
      yield `Thresholds: text ${String(limits.text)}, enhanced text ${String(limits.enhancedText)}, non-text ${String(limits.nonText)}, ΔE2000 ${String(limits.deltaE2000)}.`;
    }
  }
  if (theme.error !== undefined) {
    yield '';
    yield `**ERROR:** ${text(theme.error)}`;
    return;
  }
  const { summary, checks = [], distinctions = [], achromatopsia = [] } = theme;
  if (!summary) return;
  const minimum = theme.thresholds?.deltaE2000 ?? report.minimumDeltaE2000;
  yield '';
  yield `- ${checkSummary(checkCounts(checks, report.strict))}.`;
  yield `- ${pairSummary(pairCounts(distinctions, DISTINCT_PAIRS.length), minimum)}.`;
  yield `- ${achromatopsiaSummary(achromatopsia, minimum)}. Information does not count as a failure.`;
  yield* checkLines(checks, report.strict);
  yield* pairLines(distinctions, minimum);
}

function* reportLines(report: Report): Generator<string> {
  const { themes, themesWithFailures, failures, unreadable } = report.summary;
  const status = ['PASS', 'FAIL', 'ERROR'][exitCode(report)] ?? 'ERROR';
  yield '# vscode-theme-audit';
  yield '';
  // These complete totals precede every untrusted field and every list that may be truncated.
  yield `**Result: ${status}. ${String(themes)} theme${themes === 1 ? '' : 's'}: ${String(themesWithFailures)} with failures, ${String(failures)} failure${failures === 1 ? '' : 's'}, ${String(unreadable)} unreadable.**`;
  const parts = failureParts(report);
  if (parts.length > 0) {
    yield '';
    yield `Failures: ${parts.join(', ')}.`;
  }
  yield '';
  yield `Tool version: ${text(report.tool.version)}. Colors of VS Code ${text(report.vscode.version)} (${text(report.vscode.commit)}).`;
  yield report.strict ? 'Mode: strict (rules of 365 Day & Night).' : 'Mode: general.';
  if (report.warnings.length > 0) {
    yield '';
    yield '## Warnings';
    yield '';
    for (const warning of report.warnings) yield `- **WARNING:** ${text(warning)}`;
  }
  yield '';
  yield '## Themes';
  yield '';
  yield '| Theme | Type | Failed checks | Confused pairs | Pair–vision failures | Ignored | Unreadable |';
  yield '| --- | --- | ---: | ---: | ---: | ---: | ---: |';
  for (const theme of report.themes) {
    const summary = theme.summary;
    const pairs = summary ? String(pairCounts(theme.distinctions ?? [], DISTINCT_PAIRS.length).confused) : '—';
    yield `| ${text(theme.label)} | ${text(theme.uiTheme)} | ${summary ? String(summary.failed) : '—'} | ${pairs} | ${summary ? String(summary.confused) : '—'} | ${summary ? String(summary.ignored) : '—'} | ${theme.error === undefined ? '0' : '1'} |`;
  }
  for (const theme of report.themes) yield* themeLines(theme, report);
  for (const variety of report.variety) {
    yield '';
    yield `## Variety: ${text(variety.folder)} (${text(variety.uiTheme)})`;
    yield '';
    yield `${String(variety.themes.length)} themes compared. ${String(variety.failures.length)} variety failures, counted in the failures of the report but not in the themes with failures.`;
    if (variety.failures.length === 0) yield 'Every pair of themes stays distinct.';
    for (const failure of variety.failures) yield `- **FAIL:** ${text(failure)}`;
  }
}

/**
 * The GitHub Markdown report, at most 60,000 UTF-8 bytes so it fits both a PR comment and a job summary. Complete
 * global totals are always shown. Omitted details are announced; JSON is the complete machine-readable report.
 */
export function markdownReport(report: Report): string {
  const lines: string[] = [];
  let bytes = 0;
  // Reserve the notice even when the last line would otherwise fit: it must never be lost to the size limit.
  const budget = MAX_BYTES - Buffer.byteLength(TRUNCATED);
  for (const line of reportLines(report)) {
    const size = Buffer.byteLength(line) + 1;
    if (bytes + size > budget) return lines.join('\n') + '\n' + TRUNCATED;
    lines.push(line);
    bytes += size;
  }
  return lines.join('\n') + '\n';
}
