// The report of the maintainer profile (`--profile maintainer`): GitHub Markdown for the maintainers of a theme, with
// the results of the same audit as the other reports, their context, and what is needed to reproduce them. Internal:
// src/index.ts does not export it, and the JSON report does not change. A development skeleton: its first sections
// only, every value taken from the report and its details (src/details.ts).

import { DISTINCT_PAIRS } from './audit.ts';
import type { Check } from './audit.ts';
import { DEFAULT_THRESHOLDS } from './config.ts';
import type { Thresholds } from './config.ts';
import type { ExtensionIdentity, InputDetails, ReportDetails } from './details.ts';
import { checkCounts, failureParts, markdownText as text, pairCounts, wouldFail } from './presentation.ts';
import { exitCode } from './report.ts';
import type { Report, ThemeReport } from './report.ts';

/** `1 check`, `2 checks`; also `1 reaches`, `2 reach`: the number with the words that agree with it. */
const count = (n: number, one: string, many = `${one}s`) => `${String(n)} ${n === 1 ? one : many}`;

const TYPES: Record<string, string> = { vs: 'light', 'vs-dark': 'dark', 'hc-black': 'high contrast dark', 'hc-light': 'high contrast light' };
const themeType = (uiTheme: string) => `${TYPES[uiTheme] ?? 'unknown'}, ${text(uiTheme)}`;

const THRESHOLD_NAMES: Record<keyof Thresholds, string> = { text: 'text', enhancedText: 'enhanced text', nonText: 'non-text elements', deltaE2000: 'CIEDE2000' };

/** `publisher.name 1.2.3`, with the parts that the package.json gives. */
function extensionName({ publisher, name, version }: ExtensionIdentity): string {
  return text([[publisher, name].filter((part) => part !== undefined).join('.'), version].filter((part) => part !== undefined && part !== '').join(' '));
}

function* identification(report: Report, details: ReportDetails): Generator<string> {
  yield '## Themes audited';
  yield '';
  yield '| Theme | Type | File | Extension | Configuration |';
  yield '| --- | --- | --- | --- | --- |';
  for (const [index, theme] of report.themes.entries()) {
    const extension = details.themes[index]?.extension;
    yield `| ${text(theme.label)} | ${themeType(theme.uiTheme)} | ${text(theme.file)} | ${extension ? extensionName(extension) : 'none'} | ${theme.config === undefined ? 'none' : text(theme.config)} |`;
  }
}

/** The thresholds of each configuration that changes them, with the reference that each one replaces. */
function configuredMinimums(report: Report): string[] {
  const lines = new Map<string, string>();
  for (const theme of report.themes) {
    const { config, thresholds } = theme;
    if (config === undefined || thresholds === undefined || lines.has(config)) continue;
    const changed = (Object.keys(DEFAULT_THRESHOLDS) as (keyof Thresholds)[]).filter((key) => thresholds[key] !== DEFAULT_THRESHOLDS[key]).map((key) => {
      const [value, reference] = [thresholds[key], DEFAULT_THRESHOLDS[key]];
      return `${THRESHOLD_NAMES[key]} ${String(value)} instead of ${String(reference)} (${value < reference ? 'lowered' : 'raised'})`;
    });
    if (changed.length > 0) lines.set(config, `${text(config)}: ${changed.join(', ')}`);
  }
  return [...lines.values()];
}

function* context(report: Report): Generator<string> {
  const { text: textMinimum, enhancedText, nonText } = DEFAULT_THRESHOLDS;
  yield '## Audit context';
  yield '';
  yield `- Tool: vscode-theme-audit ${text(report.tool.version)}.`;
  yield `- Colors: those that VS Code ${text(report.vscode.version)} (commit ${text(report.vscode.commit)}) shows, from the theme, the default colors of VS Code and the colors that the extension contributes.`;
  yield report.strict
    ? '- Mode: strict, the rules of 365 Day & Night: every color that a check uses must be set by the theme, 7:1 for the main text, the styles of WCAG 1.4.1, required keys and semantic rules, and the variety between the themes of an extension.'
    : '- Mode: general.';
  yield `- Reference minimums: text ${String(textMinimum)}:1 (WCAG 2.2, 1.4.3, level AA); enhanced text ${String(enhancedText)}:1 (WCAG 2.2, 1.4.6, level AAA), a choice of this project for the text of high contrast themes and, in strict mode, for the main text; non-text elements ${String(nonText)}:1 (WCAG 2.2, 1.4.11, level AA); colors to tell apart: CIEDE2000 ${String(report.minimumDeltaE2000)} in every vision, a rule of this project, not a standard.`;
  yield '- The other minimums are rules of this project too, not of WCAG, such as those that make sure that a selection or the current line shows (1.2 to 3), and the 3:1 of the syntax colors on a selection.';
  const configured = configuredMinimums(report);
  if (configured.length > 0) yield `- Configured minimums, used instead of the reference ones: ${configured.join('; ')}.`;
  yield '- Visions: each pair of colors to tell apart is measured in normal vision and in three simulated dichromacies, protan, deutan and tritan. Achromatopsia is given for information.';
}

function* scope(): Generator<string> {
  yield '## Purpose and scope';
  yield '';
  yield 'This report is for the maintainers of the themes above. It gives the results of an automated measure of their colors: the contrast ratios of WCAG 2 between a text or an element and its background, and the CIEDE2000 difference between colors that must stay distinct. It does not test the themes with people: a measure under its minimum is a measure, not an observed difficulty of a reader.';
  yield '';
  yield 'Outside its scope: the anomalous trichromacies, since only the complete forms of color blindness are simulated, and what an extension changes in the colors once it runs.';
  yield '';
  yield 'Information does not count as a failure: outside strict mode, a missing style of WCAG 1.4.1, and a color not resolved within the scope of the audit, since a view may still choose its color in its own code; in every mode, achromatopsia.';
}

function* themeSummary(theme: ThemeReport, report: Report): Generator<string> {
  yield '';
  yield `### ${text(theme.label)} (${themeType(theme.uiTheme)})`;
  yield '';
  if (theme.error !== undefined) {
    yield `Not audited: the theme cannot be read (${text(theme.error)}).`;
    return;
  }
  const { summary, checks = [], distinctions = [], achromatopsia = [] } = theme;
  if (!summary) return;
  const minimum = theme.thresholds?.deltaE2000 ?? report.minimumDeltaE2000;
  const c = checkCounts(checks, report.strict);
  // The styles of WCAG 1.4.1 have a style for minimum, and no measure
  const style = (check: Check) => typeof check.minimum !== 'number';
  const failures = checks.filter((check) => wouldFail(check, report.strict) && check.ignored === undefined && check.status === 'fail');
  const stylesMissing = failures.filter(style).length;
  const stylesThere = checks.filter((check) => check.status === 'pass' && style(check)).length;
  const groups = [count(c.passed - stylesThere, 'reaches its minimum', 'reach their minimum')];
  if (stylesThere > 0) groups.push(count(stylesThere, 'has its style of WCAG 1.4.1', 'have their style of WCAG 1.4.1'));
  groups.push(count(failures.length - stylesMissing, 'is under its minimum', 'are under their minimum'));
  if (stylesMissing > 0) groups.push(`${count(stylesMissing, 'lacks its style', 'lack their style')} of WCAG 1.4.1, a failure in strict mode`);
  if (c.notSet > 0) groups.push(`${count(c.notSet, 'uses a color', 'use a color')} that the theme does not set, a failure in strict mode`);
  if (c.ignored > 0) groups.push(count(c.ignored, 'is ignored by the configuration', 'are ignored by the configuration'));
  const information: string[] = [];
  if (c.information > 0) information.push(`${count(c.information, 'style')} of WCAG 1.4.1 missing`);
  if (c.notShown > 0) information.push(`${count(c.notShown, 'color')} not resolved within the scope of the audit`);
  yield `- Checks: ${String(c.total)}. ${groups.join('; ')}${information.length > 0 ? `. Information: ${information.join(', ')}` : ''}.`;
  const p = pairCounts(distinctions, DISTINCT_PAIRS.length);
  const pairs: string[] = [];
  if (p.pairs > p.notMeasured) {
    pairs.push(count(p.distinct, 'stays distinct in every vision', 'stay distinct in every vision'));
    pairs.push(count(p.confused, 'is under the minimum in at least one vision', 'are under the minimum in at least one vision'));
  }
  if (p.ignored > 0) pairs.push(count(p.ignored, 'is ignored by the configuration', 'are ignored by the configuration'));
  if (p.notMeasured > 0) pairs.push(`${count(p.notMeasured, 'is', 'are')} not measured because a color is missing`);
  yield `- Pairs of colors to tell apart: ${String(p.pairs)}. ${pairs.join('; ')}.`;
  if (p.results > 0) {
    const results = [
      count(p.results - p.under - p.ignoredResults, `reaches CIEDE2000 ${String(minimum)}`, `reach CIEDE2000 ${String(minimum)}`),
      count(p.under, 'is under it', 'are under it'),
    ];
    if (p.ignoredResults > 0) results.push(count(p.ignoredResults, 'is ignored by the configuration', 'are ignored by the configuration'));
    yield `- Pair–vision results: ${String(p.results)}. ${results.join('; ')}.`;
  }
  const under = achromatopsia.filter((pair) => pair.deltaE2000 < minimum).length;
  yield achromatopsia.length === 0
    ? '- Achromatopsia, for information: no syntax pair measured.'
    : `- Achromatopsia, for information: ${String(under)} of ${count(achromatopsia.length, 'syntax pair')} under ${String(minimum)}.`;
}

function* summary(report: Report): Generator<string> {
  yield '## Summary of the results';
  for (const theme of report.themes) yield* themeSummary(theme, report);
  for (const variety of report.variety) {
    yield '';
    yield `### Variety between the themes of ${text(variety.folder)} (${themeType(variety.uiTheme)})`;
    yield '';
    yield `- ${count(variety.themes.length, 'theme')} compared: ${count(variety.failures.length, 'variety failure')}, counted in the failures of the report but in no theme.`;
  }
}

function* result(report: Report): Generator<string> {
  const code = exitCode(report);
  const { themes, themesWithFailures, failures, unreadable } = report.summary;
  const parts = failureParts(report);
  yield '## Technical result';
  yield '';
  yield `**${['PASS', 'FAIL', 'ERROR'][code] ?? 'ERROR'}**, exit code ${String(code)}, as with the ci profile: ${count(themes, 'theme')}, ${String(themesWithFailures)} with failures, ${count(failures, 'failure')}${parts.length > 0 ? ` (${parts.join(', ')})` : ''}, ${String(unreadable)} unreadable.`;
  const unread = report.themes.filter((theme) => theme.error !== undefined);
  if (unread.length > 0) {
    yield '';
    yield '### Themes that cannot be read';
    yield '';
    for (const theme of unread) yield `- ${text(theme.label)}: ${text(theme.error ?? '')}`;
  }
  const warnings = [...report.warnings.map((warning) => text(warning)), ...report.themes.flatMap((theme) => theme.warnings.map((warning) => `${text(theme.label)}: ${text(warning)}`))];
  if (warnings.length > 0) {
    yield '';
    yield '### Warnings';
    yield '';
    for (const warning of warnings) yield `- ${warning}`;
  }
}

const INPUTS: Record<InputDetails['kind'], string> = {
  'theme file': 'theme file', 'extension folder': 'extension folder', vsix: 'packaged extension', 'open-vsx': 'extension of Open VSX',
};

function* reproducibility(report: Report, details: ReportDetails): Generator<string> {
  const configs = [...new Set(report.themes.flatMap((theme) => (theme.config === undefined ? [] : [theme.config])))];
  yield '## Reproducibility';
  yield '';
  yield `- vscode-theme-audit ${text(report.tool.version)}, with the colors of VS Code ${text(report.vscode.version)} (commit ${text(report.vscode.commit)}), in ${report.strict ? 'strict mode (`--strict`)' : 'general mode'}.`;
  yield `- Configuration: ${configs.length === 0 ? 'none' : configs.map((config) => text(config)).join(', ')}.`;
  for (const { kind, name, sha256 } of details.inputs) {
    yield `- Input: ${INPUTS[kind]} ${text(name)}${sha256 === undefined ? '' : ` (SHA-256 of its .vsix file: ${sha256})`}.`;
  }
  yield '- The paths of the files are relative to the folder where the command ran.';
  yield '- Every measure: the same inputs and options with `--format json` instead of `--profile maintainer` write the JSON report, format 1, described by `schema/report-v1.schema.json` in the package. Its measures can differ in their last digits between versions of Node.js.';
}

function* lines(report: Report, details: ReportDetails): Generator<string> {
  yield '# Accessibility audit for theme maintainers';
  yield '';
  yield '> **Development skeleton** of the maintainer profile of vscode-theme-audit: its sections and wording will change, and it is not meant to be shared yet.';
  for (const section of [identification(report, details), context(report), scope(), summary(report), result(report), reproducibility(report, details)]) {
    yield '';
    yield* section;
  }
}

/** The report of the maintainer profile, in GitHub Markdown. */
export function maintainerReport(report: Report, details: ReportDetails): string {
  return `${[...lines(report, details)].join('\n')}\n`;
}
