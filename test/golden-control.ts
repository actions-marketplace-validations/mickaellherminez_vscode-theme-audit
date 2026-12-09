// The automatic control of general mode: between the reference of the golden tests and the next release, its reports may
// only change as test/golden-rules.ts declares. The control computes the report that the sources must write, from the
// JSON report of the reference, the rules and the theme files; the golden tests and `scripts/golden.ts --compare` then
// compare the output with it as they compare the other outputs with the reference, byte for byte. Where no rule changes
// a result, the output expected is the one of the reference itself.
//
// What a rule declares is measured here from its keys, never read in the report of the sources: the two colors as they
// show, with the correction of the terminal or the opacity that VS Code gives when the rule declares it, their contrast
// and the status, then the thresholds and the exceptions of the configuration. The summaries and the exit code are counted
// again from the results, and so are the warnings about the exceptions that name nothing, or only results that pass. The
// text and Markdown reports are written from the same data as the JSON report. The control first checks that the sources
// still write those of the reference from its JSON report, byte for byte: no rule can change their wording. Then it writes
// the expected ones from the expected report, with the functions of the sources in the golden tests, which run without
// npm, and with those of the reference in --compare. Where a rule gives a kind of result that the reference never gives,
// it replaces the texts that TEXT_CHANGES declares, and no function of the sources writes that kind of result for it.
//
// The syntax contexts of part 5 are measured here too, from the table of src/contexts.ts: the color of each context with
// the TextMate and semantic colors of the package, the weakest one for a contrast, the closest pair of main roles in one
// language for a pair, and the rule that gives each color, found by giving each rule a color of its own. SYNTAX_CHANGES
// declares the changes that are not about one check.
//
// The control uses the functions of the package that read a theme, find the color of a key or of TextMate scopes and a
// semantic token, compose and compare two colors, simulate a vision, correct a text as the terminal does, and apply a
// configuration, which have their own tests. It proves that the sources do what the rules say, not that a rule is what
// VS Code shows: the pull request that adds the rule gives that proof.

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { DISTINCT_TOKENS, terminalColor } from '../src/audit.ts';
import type { Check, Distinction, SyntaxColor, ThemeAudit } from '../src/audit.ts';
import { contrast, over, parse } from '../src/color.ts';
import { WorkbenchColors, extensionColors } from '../src/colors.ts';
import { applyConfig, loadConfig } from '../src/config.ts';
import type { Config, Exception } from '../src/config.ts';
import { MAIN_ROLES, SYNTAX_CONTEXTS } from '../src/contexts.ts';
import type { SyntaxContext } from '../src/contexts.ts';
import { deltaE, deltaE2000 } from '../src/difference.ts';
import { markdownReport } from '../src/markdown.ts';
import { textReport } from '../src/report.ts';
import type { Report, ThemeReport, ThemeSummary } from '../src/report.ts';
import { SemanticTokenColors, withSemantic } from '../src/semantic.ts';
import { ACHROMATOPSIA, VIEWS } from '../src/simulation.ts';
import type { Simulation, View } from '../src/simulation.ts';
import { loadTheme } from '../src/theme.ts';
import type { Theme, UiTheme } from '../src/theme.ts';
import { TokenColors, normalizeColor } from '../src/tokens.ts';
import { VSCODE_COLORS } from '../src/vscode-colors.ts';
import { TEXT_CHANGES, renamedCheck } from './golden-rules.ts';
import type { Key, Measure, Rule, SyntaxChange, SyntaxColors, TextChange } from './golden-rules.ts';
import { REFERENCE, compareJson, firstDifference } from './golden.ts';
import type { ReportFormat } from './golden.ts';

/** The path of a file that a report names: a theme, or a configuration. */
export type PathOf = (name: string) => string;

/** The report that the sources must write for an audit in general mode. */
export interface Expected {
  /** The report of the reference. */
  reference: Report;
  /** The same report, with what the rules change. */
  report: Report;
  exitCode: 0 | 1 | 2;
  /** The results that a rule gives. */
  ruled: ReadonlyMap<Check, Rule>;
  /** The rules and the syntax changes that change results of the reference, with the number of these results. */
  changed: ReadonlyMap<Rule | SyntaxChange, number>;
}

/** The colors that VS Code shows for a theme, with those that its extension contributes: the nearest package.json. */
function themeColors(theme: Theme, file: string, uiTheme: UiTheme): WorkbenchColors {
  let folder = dirname(file);
  while (!existsSync(join(folder, 'package.json')) && dirname(folder) !== folder) folder = dirname(folder);
  const contributed = existsSync(join(folder, 'package.json')) ? extensionColors(folder).colors : {};
  return new WorkbenchColors(theme, uiTheme, { ...VSCODE_COLORS, ...contributed });
}

// ----- Syntax contexts

/** The color of a syntax context: its TextMate color, then its semantic color when the theme enables them. */
type ContextColor = (context: SyntaxContext) => string;

function contextColors(theme: Theme, uiTheme: UiTheme): ContextColor {
  const textMate = new TokenColors(theme, uiTheme);
  const semantic = new SemanticTokenColors(theme, uiTheme);
  return ({ scopes, semantic: token, language }) => withSemantic(
    textMate.style(scopes), token && semantic.enabled ? semantic.style(token.type, token.modifiers, language) : undefined,
  ).foreground.toUpperCase();
}

/** The selectors of a TextMate rule as vscode-textmate reads them: a text is cut at its commas, without those at its ends. */
function selectors(scope: unknown): string[] {
  if (Array.isArray(scope)) return scope.map(String);
  let text = String(scope);
  while (text.startsWith(',')) text = text.slice(1);
  while (text.endsWith(',')) text = text.slice(0, -1);
  return text.split(',');
}

/**
 * Semantic scope matchers accept parenthesized expressions. Only commas outside them separate the selectors whose
 * colors identify their rules; TextMate itself reads commas differently, as selectors() above does.
 */
function semanticSelectors(scope: unknown): string[] {
  return (Array.isArray(scope) ? scope : [scope]).flatMap((value) => {
    const text = String(value);
    const found: string[] = [];
    let start = 0;
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') depth = Math.max(0, depth - 1);
      else if (text[i] === ',' && depth === 0) {
        found.push(text.slice(start, i).trim());
        start = i + 1;
      }
    }
    found.push(text.slice(start).trim());
    return found;
  });
}

/**
 * The rule that gives each context its color, without tracing a rule: selectors get distinct colors that none of the
 * original contexts uses. TextMate and semantic scope resolution read selectors and invalid colors differently, so each
 * has its own marked theme. Whether a semantic foreground applies comes from the original theme, before marking changes
 * its color index: an invalid TextMate color can be a semantic fallback only when that original index contains it.
 */
function contextOrigins(theme: Theme, uiTheme: UiTheme): (context: SyntaxContext) => Pick<SyntaxColor, 'origin' | 'selector'> {
  const origins = new Map<string, Pick<SyntaxColor, 'origin' | 'selector'>>();
  const textMate = new TokenColors(theme, uiTheme);
  const semantic = new SemanticTokenColors(theme, uiTheme);
  const semanticColors = new Map(SYNTAX_CONTEXTS.map((context) => [context,
    context.semantic ? semantic.style(context.semantic.type, context.semantic.modifiers, context.language)?.foreground : undefined,
  ]));
  const used = new Set(SYNTAX_CONTEXTS.flatMap((context) => [textMate.style(context.scopes).foreground, semanticColors.get(context)]
    .flatMap((color) => (color === undefined ? [] : [color.toUpperCase()]))));
  let next = 0;
  const mark = (origin: SyntaxColor['origin'], selector: string) => {
    let color: string;
    do {
      if (++next > 0xFFFFFF) throw new Error('no unused color for the syntax origin control');
      color = `#${next.toString(16).padStart(6, '0').toUpperCase()}01`;
    } while (used.has(color));
    origins.set(color, { origin, selector });
    return color;
  };
  const tokenColors = (fallback: boolean) => theme.tokenColors.flatMap((rule) => {
    const { scope, settings } = rule;
    if (!scope || !settings || typeof settings.foreground !== 'string'
      || (fallback ? settings.foreground === '' : normalizeColor(settings.foreground) === undefined)) return [rule];
    const all = fallback ? semanticSelectors(scope) : selectors(scope);
    // One selector alone keeps its rule, whose scope VS Code compares (token.info-token).
    if (all.length === 1 && typeof scope === 'string') return [{ ...rule, settings: { ...settings, foreground: mark('tokenColors', scope.trim()) } }];
    return all.map((selector) => ({ ...rule, scope: [selector], settings: { ...settings, foreground: mark('tokenColors', selector.trim()) } }));
  });
  const markedTextMate = new TokenColors({ ...theme, tokenColors: tokenColors(false) }, uiTheme);
  const semanticTokenColors = theme.semanticTokenColors.map((rule) => {
    const { style, selector } = rule;
    if (typeof style === 'string') return { ...rule, style: mark('semanticTokenColors', selector) };
    if (typeof style === 'object' && style !== null && typeof (style as { foreground?: unknown }).foreground === 'string') {
      return { ...rule, style: { ...style, foreground: mark('semanticTokenColors', selector) } };
    }
    return rule;
  });
  const markedSemantic = new SemanticTokenColors({ ...theme, tokenColors: tokenColors(true), semanticTokenColors }, uiTheme);
  return (context) => {
    const token = context.semantic;
    const color = semanticColors.get(context) !== undefined && token
      ? markedSemantic.style(token.type, token.modifiers, context.language)?.foreground
      : markedTextMate.style(context.scopes).foreground;
    const origin = color === undefined ? undefined : origins.get(color.toUpperCase());
    if (!origin && semanticColors.get(context) !== undefined) throw new Error('the syntax origin control lost a semantic foreground');
    return origin ?? { origin: 'default' };
  };
}

/** Each syntax context once, with its color and the rule that gives it, as the JSON report gives them. */
export function syntaxField(theme: Theme, uiTheme: UiTheme): SyntaxColor[] {
  const [color, origin] = [contextColors(theme, uiTheme), contextOrigins(theme, uiTheme)];
  return SYNTAX_CONTEXTS.map((context) => ({
    category: context.category, language: context.language, role: context.role, scopes: [...context.scopes],
    ...(context.semantic ? { semantic: [context.semantic.type, ...context.semantic.modifiers].join('.') } : {}),
    color: color(context), ...origin(context),
  }));
}

type Models = Readonly<Record<string, Simulation | null>>;
type SyntaxPair = Omit<Distinction, 'view' | 'status'>;

/**
 * The syntax pairs for some simulation models: for two categories, their contexts of the main role in the same language,
 * but two with the same scopes and semantic token, the smallest difference counting, the first pair and the first model on
 * a tie. A transparent color is on the editor background. From the closest pair to the farthest, the first one on a tie.
 */
function syntaxPairs(color: ContextColor, editor: string, models: Models): SyntaxPair[] {
  const shown = (context: SyntaxContext) => {
    const own = color(context);
    return parse(own).alpha < 1 ? over(own, over(editor, editor)) : own;
  };
  const main = (category: string) => SYNTAX_CONTEXTS.filter((context) => context.category === category && context.role === MAIN_ROLES[context.category]);
  const found: SyntaxPair[] = [];
  for (const [i, a] of DISTINCT_TOKENS.entries()) {
    for (const b of DISTINCT_TOKENS.slice(i + 1)) {
      let best: SyntaxPair | undefined;
      for (const x of main(a)) {
        for (const y of main(b)) {
          if (x.language !== y.language || (x.scopes.join(' ') === y.scopes.join(' ') && JSON.stringify(x.semantic) === JSON.stringify(y.semantic))) continue;
          const [cx, cy] = [shown(x), shown(y)];
          for (const [model, simulation] of Object.entries(models)) {
            const value = deltaE2000(cx, cy, simulation);
            if (best !== undefined && value >= best.deltaE2000) continue;
            best = {
              pair: [a, b], deltaE2000: value, model: model === '' ? null : model, cie76: deltaE(cx, cy, simulation),
              colors: [cx.toUpperCase(), cy.toUpperCase()], contexts: [{ language: x.language, role: x.role }, { language: y.language, role: y.role }],
            };
          }
        }
      }
      if (best) found.push(best);
    }
  }
  return found.sort((x, y) => x.deltaE2000 - y.deltaE2000);
}

const isSyntax = (color: Key | SyntaxColors): color is SyntaxColors => typeof color === 'object' && 'syntax' in color;

/**
 * A color drawn with an opacity in percent over an opaque one, as the screen shows it. Computed with whole numbers, so that
 * a channel exactly halfway is seen as such: 165 at 50% over 0 is 82.5, which shows as 83.
 */
export function drawn(color: string, on: string, opacity: number): string {
  const { rgb, alpha } = parse(color);
  const [top, under] = [rgb, parse(on).rgb].map((channels) => channels.map((v) => Math.round(v * 255))) as [number[], number[]];
  const [part, whole] = [Math.round(alpha * 255) * opacity, 255 * 100];
  const mixed = top.map((v, i) => Math.floor((2 * (v * part + (under[i] ?? 0) * (whole - part)) + whole) / (2 * whole)));
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** The check that a rule gives for a theme, before its configuration. */
function measure({ label, color, on, terminalContrast, opacity, minimum, information }: Measure, colors: WorkbenchColors, uiTheme: UiTheme, contextColor: () => ContextColor): Check {
  const find = (key: Key) => [key].flat().map((name) => colors.get(name).color).find((found) => found !== undefined);
  // Each color over the one under it, from the last one, whose transparency the audit ignores. A color that is not
  // there, or that is transparent over nothing, gives a missing result.
  const place = (top: string | undefined, under: string | undefined) => (
    top === undefined || (under === undefined && parse(top).alpha < 1) ? undefined : over(top, under ?? top)
  );
  const [last, ...closer] = on.map(find).reverse();
  const under = closer.reduce((below, top) => place(top, below), last === undefined ? undefined : over(last, last));
  const needed = typeof minimum === 'number' ? minimum : minimum[uiTheme];
  const more = information ? { information: true as const } : {};
  if (isSyntax(color)) {
    if (under === undefined) return { label, value: null, minimum: needed, status: 'missing', ...more };
    let lowest: { value: number; top: string; context: SyntaxContext } | undefined;
    for (const context of SYNTAX_CONTEXTS.filter(({ category }) => category === color.syntax)) {
      const top = place(contextColor()(context), under) ?? '';
      const value = contrast(top, under);
      if (lowest === undefined || value < lowest.value) lowest = { value, top, context };
    }
    if (!lowest) throw new Error(`no syntax context for ${color.syntax}`);
    const { value, top, context } = lowest;
    return { label, value, minimum: needed, status: value >= needed ? 'pass' : 'fail', colors: [top, under], ...more, context: { language: context.language, role: context.role } };
  }
  const text = find(color);
  const top = under === undefined ? undefined : opacity === undefined || text === undefined ? place(text, under) : drawn(text, under, opacity);
  if (top === undefined || under === undefined) return { label, value: null, minimum: needed, status: 'missing', ...more };
  // The terminal only changes a text under its own minimum contrast, which is not the one of the check
  const shown = terminalContrast === undefined ? top : terminalColor(top, under, terminalContrast);
  const value = contrast(shown, under);
  return { label, value, minimum: needed, status: value >= needed ? 'pass' : 'fail', colors: [shown, under], ...more };
}

/** The configuration of a theme, if any, read once by the name that the report gives. */
type ConfigOf = (theme: ThemeReport) => Config | undefined;

function configReader(pathOf: PathOf): ConfigOf {
  const configs = new Map<string, Config>();
  return ({ config: name }) => {
    if (name === undefined) return undefined;
    const config = configs.get(name) ?? loadConfig(pathOf(name));
    configs.set(name, config);
    return config;
  };
}

/** What the control reads for a theme: its files, at the first rule that needs them, and its configuration. */
interface Read {
  theme: Theme;
  colors: WorkbenchColors;
  config: Config | undefined;
  /** The colors of the syntax contexts, computed once. */
  contexts: () => ContextColor;
}

function reader(theme: ThemeReport, pathOf: PathOf, configOf: ConfigOf): () => Read {
  let read: Read | undefined;
  return () => {
    if (read) return read;
    const loaded = loadTheme(pathOf(theme.file));
    let contexts: ContextColor | undefined;
    read = {
      theme: loaded, colors: themeColors(loaded, pathOf(theme.file), theme.uiTheme), config: configOf(theme),
      contexts: () => (contexts ??= contextColors(loaded, theme.uiTheme)),
    };
    return read;
  };
}

/** The results of a theme, with the thresholds and the exceptions of its configuration. */
function configured(audit: ThemeAudit, theme: ThemeReport, config: Config | undefined): ThemeAudit {
  return config === undefined ? audit : applyConfig(audit, config, theme.label, { used: new Set(), needed: new Set() });
}

/** Measures the rules of a theme, with its configuration. */
function measurer(theme: ThemeReport, read: () => Read): (after: Measure) => Check {
  return (after) => {
    const { colors, config, contexts } = read();
    const check = measure(after, colors, theme.uiTheme, contexts);
    return configured({ checks: [check], distinctions: [], achromatopsia: [] }, theme, config).checks[0] ?? check;
  };
}

/** The syntax pairs of a theme in each vision, before the pairs of the other colors of that vision, which do not change. */
function syntaxDistinctions(theme: ThemeReport, read: Read, distinctions: readonly Distinction[]): Distinction[] {
  const editor = read.colors.get('editor.background').color;
  if (editor === undefined) throw new Error(`${theme.label}: no editor background, and pairs`);
  const syntax = new Set<string>(DISTINCT_TOKENS);
  const found = (Object.entries(VIEWS) as [View, Models][]).flatMap(([view, models]) => [
    ...syntaxPairs(read.contexts(), editor, models).map(({ pair, deltaE2000: value, model, cie76, colors, contexts }): Distinction => ({
      view, pair, deltaE2000: value, model, cie76, colors, ...(contexts ? { contexts } : {}), status: value >= 7 ? 'pass' : 'fail',
    })),
    ...distinctions.filter((result) => result.view === view && !result.pair.every((name) => syntax.has(name))),
  ]);
  return configured({ checks: [], distinctions: found, achromatopsia: [] }, theme, read.config).distinctions;
}

/** The rule about a check of the reference, if any. */
function ruleOf(rules: readonly Rule[], label: string, uiTheme: UiTheme): Rule | undefined {
  const [rule, ...others] = rules.filter(({ before, types }) => before === label && (types === undefined || types.includes(uiTheme)));
  if (others.length > 0) throw new Error(`two rules change "${label}" in ${uiTheme} themes`);
  return rule;
}

/** The summary of a theme in general mode, counted from its results. */
function summarize(checks: readonly Check[], distinctions: readonly Distinction[]): ThemeSummary {
  const fails = (result: Check | Distinction) => result.status === 'fail' && result.ignored === undefined && !('information' in result);
  return {
    checks: checks.length,
    failed: checks.filter(fails).length,
    missing: checks.filter((check) => check.status === 'missing').length,
    information: checks.filter((check) => check.information === true && check.status !== 'pass').length,
    pairs: distinctions.length,
    confused: distinctions.filter(fails).length,
    ignored: [...checks, ...distinctions].filter((result) => result.ignored !== undefined && result.status === 'fail').length,
  };
}

/** The summary of a report in general mode, counted from its themes. */
function summarizeReport(themes: readonly ThemeReport[]): Report['summary'] {
  const failures = themes.map(({ summary }) => (summary?.failed ?? 0) + (summary?.confused ?? 0));
  return {
    themes: themes.length,
    themesWithFailures: failures.filter((count) => count > 0).length,
    failures: failures.reduce((sum, count) => sum + count, 0),
    unreadable: themes.filter((theme) => theme.error !== undefined).length,
  };
}

/** How a warning names an exception. */
function nameOf(exception: Exception): string {
  const name = 'check' in exception ? `the check "${exception.check}"` : `the pair ${exception.pair.join(' / ')}${exception.view === undefined ? '' : ` (${exception.view})`}`;
  return exception.theme === undefined ? name : `${name} of the theme "${exception.theme}"`;
}

// Renames already present in npm 0.3.0, frozen independently of the current engine and change declarations.
// The archived 0.2.2 reports predate them; their tests supply the renames through their own rules.
const PUBLISHED_RENAMES: ReadonlyMap<string, readonly string[]> = new Map([
  ...['modified', 'added', 'deleted', 'untracked', 'conflicting'].map((state): [string, string[]] => [
    `gitDecoration.${state}ResourceForeground / list.activeSelectionBackground`,
    [`gitDecoration.${state}ResourceForeground / list.inactiveSelectionBackground`],
  ]),
  ['tab.activeForeground / tab.activeBackground', ['modernEditorTab.activeForeground / editor.background']],
  ['tab.inactiveForeground / tab.inactiveBackground', [
    'tab.inactiveForeground / editorGroupHeader.connectedTabsBackground', 'foreground (dimmed) / editorGroupHeader.connectedTabsBackground',
  ]],
  ['panelTitle.activeForeground / panel.background', ['modernTab.activeForeground / panel.background']],
  ['panelTitle.inactiveForeground / panel.background', ['panelTitle.inactiveForeground / editorGroupHeader.connectedTabsBackground']],
  ['activityBar.foreground / activityBar.background', ['modernActivityBarItem.activeForeground / active item']],
  ['activityBar.inactiveForeground / activityBar.background', ['activityBar.inactiveForeground / modernActivityBar.background']],
  ['sideBarSectionHeader.foreground / sideBarSectionHeader.background', ['sideBarSectionHeader.foreground / sideBar.background']],
]);

/**
 * The warnings about the exceptions that do nothing, which end those of a report: an exception that names no result,
 * then one that names no result below its minimum. For each result, the first exception that names it counts. With the
 * rules, an exception that names nothing can have the label that a check had: its warning then gives the new one.
 */
function exceptionWarnings(themes: readonly ThemeReport[], configOf: ConfigOf, rules: readonly Rule[], published: ReadonlyMap<string, readonly string[]>): string[] {
  const configs = new Map<string, { config: Config; used: Set<Exception>; needed: Set<Exception> }>();
  for (const theme of themes) {
    const config = configOf(theme);
    if (theme.config === undefined || config === undefined) continue;
    const use = configs.get(theme.config) ?? { config, used: new Set(), needed: new Set() };
    configs.set(theme.config, use);
    const exceptions = config.ignore.filter((exception) => exception.theme === undefined || exception.theme === theme.label);
    const count = (exception: Exception | undefined, { status }: Check | Distinction) => {
      if (exception === undefined) return;
      use.used.add(exception);
      if (status === 'fail') use.needed.add(exception);
    };
    for (const check of theme.checks ?? []) count(exceptions.find((e) => 'check' in e && e.check === check.label), check);
    for (const result of theme.distinctions ?? []) {
      const pair = [...result.pair].sort().join('\n');
      count(exceptions.find((e) => 'pair' in e && [...e.pair].sort().join('\n') === pair && (e.view ?? result.view) === result.view), result);
    }
  }
  return [...configs].flatMap(([file, { config, used, needed }]) => config.ignore.filter((exception) => !needed.has(exception)).map((exception) => {
    const name = `${file}: ${nameOf(exception)}`;
    if (used.has(exception)) return `${name} passes: the exception can be removed`;
    const labels = 'check' in exception ? [
      ...(published.get(exception.check) ?? []),
      ...rules.flatMap(({ before, after }) => (before === exception.check && after !== null && after.label !== before ? [after.label] : [])),
    ] : [];
    return labels.length === 0 ? `${name} matches nothing: fix its name or remove it` : `${name} ${renamedCheck([...new Set(labels)])}`;
  }));
}

/** The same values, but for the last digits of the measures, which depend on where they are computed. */
const same = (a: unknown, b: unknown): boolean => compareJson(JSON.stringify(a), JSON.stringify(b)).same;

/**
 * What the sources must report for an audit, from the JSON report of the reference, with what the rules and the syntax
 * changes change.
 */
export function expectedReport(json: string, rules: readonly Rule[], pathOf: PathOf, syntaxChanges: readonly SyntaxChange[] = []): Expected {
  const reference = JSON.parse(json) as Report;
  if (reference.strict) throw new Error('the rules are about general mode: the reports of strict mode do not change');
  const ruled = new Map<Check, Rule>();
  const changed = new Map<Rule | SyntaxChange, number>();
  const configOf = configReader(pathOf);
  const declared = (what: SyntaxChange['changes']) => syntaxChanges.find(({ changes }) => changes === what);
  const count = (change: SyntaxChange, before: unknown, after: unknown) => {
    if (!same(before, after)) changed.set(change, (changed.get(change) ?? 0) + 1);
  };
  const themes = reference.themes.map((theme): ThemeReport => {
    const { checks, distinctions, achromatopsia, summary } = theme;
    if (!checks || !distinctions || !achromatopsia || !summary) return theme;
    if (!same(summarize(checks, distinctions), summary)) throw new Error(`the control does not count the results of a theme as ${REFERENCE.version} does`);
    const read = reader(theme, pathOf, configOf);
    const result = measurer(theme, read);
    const now = checks.flatMap((check): Check[] => {
      const rule = ruleOf(rules, check.label, theme.uiTheme);
      if (!rule) return [check];
      const expected = rule.after === null ? undefined : result(rule.after);
      if (expected === undefined || !same(check, expected)) changed.set(rule, (changed.get(rule) ?? 0) + 1);
      if (expected === undefined) return [];
      ruled.set(expected, rule);
      return [expected];
    });
    if (new Set(now.map((check) => check.label)).size < now.length) throw new Error(`the rules give the same label to two checks of a ${theme.uiTheme} theme`);
    const syntax = { pairs: declared('pairs'), achromatopsia: declared('achromatopsia'), field: declared('syntax') };
    const pairs = syntax.pairs ? syntaxDistinctions(theme, read(), distinctions) : distinctions;
    if (syntax.pairs) count(syntax.pairs, distinctions, pairs);
    let without = achromatopsia;
    if (syntax.achromatopsia) {
      const editor = read().colors.get('editor.background').color ?? '';
      without = syntaxPairs(read().contexts(), editor, { '': ACHROMATOPSIA }).map(({ pair, deltaE2000: value, cie76, colors, contexts }) => ({ pair, deltaE2000: value, cie76, colors, ...(contexts ? { contexts } : {}) }));
      count(syntax.achromatopsia, achromatopsia, without);
    }
    const field = syntax.field ? { syntax: syntaxField(read().theme, theme.uiTheme) } : {};
    if (syntax.field) count(syntax.field, null, field.syntax);
    return { ...theme, summary: summarize(now, pairs), checks: now, distinctions: pairs, achromatopsia: without, ...field };
  });
  if (!same(summarizeReport(reference.themes), reference.summary)) throw new Error(`the control does not count the failures as ${REFERENCE.version} does`);
  const summary = summarizeReport(themes);
  let { warnings } = reference;
  if (changed.size > 0) {
    const published = reference.tool.version === '0.2.2' ? new Map<string, readonly string[]>() : PUBLISHED_RENAMES;
    // The same count first gives the warnings of the reference from its own results: they end its list
    const before = exceptionWarnings(reference.themes, configOf, [], published);
    const others = warnings.slice(0, warnings.length - before.length);
    if (!same([...others, ...before], warnings)) throw new Error(`the control does not write the warnings about the exceptions as ${REFERENCE.version} does`);
    warnings = [...others, ...exceptionWarnings(themes, configOf, rules, published)];
  }
  return {
    reference, report: { ...reference, warnings, themes, summary }, ruled, changed,
    exitCode: summary.unreadable > 0 ? 2 : summary.failures > 0 ? 1 : 0,
  };
}

/** The functions that write the text and Markdown reports. */
export interface Writers {
  text: (report: Report) => string;
  markdown: (report: Report) => string;
}

const SOURCES: Writers = { text: textReport, markdown: markdownReport };

/** A report in a format, as the command writes it. */
const write = (report: Report, format: ReportFormat, writers: Writers): string => (
  format === 'json' ? `${JSON.stringify(report, null, 2)}\n` : writers[format](report)
);

/** A report where the results of the kinds that the reference never gives are of the kind that it writes in the same way. */
function withKnownResults(report: Report, changes: readonly TextChange[]): Report {
  const known = (check: Check): Check => {
    const change = changes.find(({ about }) => about(check));
    return change === undefined ? check : { label: check.label, ...change.like };
  };
  return { ...report, themes: report.themes.map((theme) => (theme.checks === undefined ? theme : { ...theme, checks: theme.checks.map(known) })) };
}

/** The limit of the Markdown report, and what ends a report that reaches it. */
const MARKDOWN_BYTES = 60_000;
const TRUNCATED = '\n**Details truncated:** this report is limited to 60,000 UTF-8 bytes. The totals above cover the complete audit. Use `--json` or `--format json` for every result.\n';

/** The lines of a Markdown report that fit the limit, as the report takes them: a longer text can leave the last ones out. */
function fitted(lines: readonly string[], truncated: boolean): string {
  let bytes = 0;
  const left = lines.findIndex((line) => (bytes += Buffer.byteLength(line) + 1) > MARKDOWN_BYTES - Buffer.byteLength(TRUNCATED));
  return `${lines.slice(0, left < 0 ? undefined : left).join('\n')}\n${truncated || left >= 0 ? TRUNCATED : ''}`;
}

/** A text or Markdown report of the reference, with the changes declared: each once, in the line that counts the checks of a theme. */
function withTextChanges(output: string, report: Report, format: 'text' | 'markdown', changes: readonly TextChange[]): string {
  const truncated = format === 'markdown' && output.endsWith(TRUNCATED);
  const lines = output.slice(0, truncated ? -TRUNCATED.length : undefined).split('\n').slice(0, -1);
  let at = -1;
  for (const { label, checks } of report.themes) {
    if (checks === undefined) continue;
    const start = `${format === 'text' ? '  ' : '- '}${String(checks.length)} check${checks.length === 1 ? '' : 's'}: `;
    at = lines.findIndex((line, i) => i > at && line.startsWith(start));
    // A truncated report can stop before the theme
    if (at < 0 && truncated) break;
    for (const change of changes.filter(({ about }) => checks.some(about))) {
      const { before, after } = change.text(checks);
      const [first, last, ...others] = (lines[at] ?? '').split(before);
      if (first === undefined || last === undefined || others.length > 0) throw new Error(`${label}: the ${format} report of ${REFERENCE.version} does not write once what this change replaces (${change.why}): ${before}`);
      if (truncated && Buffer.byteLength(after) < Buffer.byteLength(before)) throw new Error(`${label}: a shorter text in a truncated report (${change.why})`);
      lines[at] = first + after + last;
    }
  }
  return format === 'text' ? `${lines.join('\n')}\n` : fitted(lines, truncated);
}

/**
 * What the sources must write in a format, where the reference wrote `output`. Throws when they no longer write that
 * output from the JSON report of the reference: the text or Markdown report has changed, for the same results. Without
 * this, a rule would hide that change, since the functions of the sources then write both reports that are compared.
 *
 * `published` are the functions of the reference itself: with them, a change also shows when it is only about a kind of
 * result that the reference never gives, that a rule adds, and that no text change is about.
 */
export function expectedOutput(
  { reference, report, changed }: Expected, format: ReportFormat, output: string,
  { sources = SOURCES, published, changes = TEXT_CHANGES }: { sources?: Writers; published?: Writers; changes?: readonly TextChange[] } = {},
): string {
  const again = write(reference, format, sources);
  if (again !== output) throw new Error(`for the same results, the ${format} report is not the one that ${REFERENCE.version} writes, at ${firstDifference(output, again)}`);
  if (changed.size === 0) return output;
  if (format === 'json') return write(report, format, sources);
  const known = write(withKnownResults(report, changes), format, published ?? sources);
  const written = published === undefined ? known : write(report, format, published);
  if (written !== known) throw new Error(`${REFERENCE.version} does not write the results of a text change as the change says, at ${firstDifference(written, known)}`);
  return withTextChanges(known, report, format, changes);
}

/** A text change needs a kind of result absent from its reference, and present in the expected report. */
export function unusedTextChanges(changes: readonly TextChange[], reports: readonly Expected[]): TextChange[] {
  const has = (report: Report, about: TextChange['about']) => report.themes.some(({ checks }) => checks?.some(about) === true);
  return changes.filter(({ about }) => !reports.some(({ reference, report }) => !has(reference, about) && has(report, about)));
}

/** The rules or the syntax changes that change no result of these reports: nothing shows that the sources apply them. */
export function unusedRules<Change extends Rule | SyntaxChange>(rules: readonly Change[], reports: readonly Expected[]): Change[] {
  return rules.filter((rule) => !reports.some(({ changed }) => changed.has(rule)));
}

/** What differs between the report expected and the JSON report that the sources wrote, for people. */
export function reportDifferences({ report, ruled }: Expected, output: string): string[] {
  const actual = JSON.parse(output) as Report;
  const found: string[] = [];
  const compare = (where: string, a: object, b: object, left: readonly string[]) => {
    const [old, now] = [new Map<string, unknown>(Object.entries(a)), new Map<string, unknown>(Object.entries(b))];
    for (const key of new Set([...old.keys(), ...now.keys()])) {
      if (!left.includes(key) && !same(old.get(key) ?? null, now.get(key) ?? null)) found.push(`${where}"${key}" changes without a rule`);
    }
  };
  for (const [i, theme] of report.themes.entries()) {
    const other = actual.themes[i];
    if (!other) {
      found.push(`${theme.label}: the theme is not there`);
      continue;
    }
    const [checks, others] = [theme.checks ?? [], other.checks ?? []];
    const [labels, now] = [checks, others].map((list) => list.map((check) => check.label)) as [string[], string[]];
    const removed = labels.filter((label) => !now.includes(label));
    const added = now.filter((label) => !labels.includes(label));
    found.push(...removed.map((label) => `${theme.label}: the check "${label}" is not there`));
    found.push(...added.map((label) => `${theme.label}: the check "${label}" is there without a rule`));
    if (removed.length + added.length === 0 && labels.join('\n') !== now.join('\n')) found.push(`${theme.label}: the order of the checks changes`);
    for (const check of checks) {
      const result = others.find(({ label }) => label === check.label);
      if (!result || same(check, result)) continue;
      const rule = ruled.get(check);
      found.push(`${theme.label}: the check "${check.label}" ${rule ? `is not what its rule gives (${rule.task})` : 'changes without a rule'}: ${JSON.stringify(result)} instead of ${JSON.stringify(check)}`);
    }
    compare(`${theme.label}: `, theme, other, ['checks']);
  }
  compare('', report, actual, ['themes', 'tool']);
  return found;
}
