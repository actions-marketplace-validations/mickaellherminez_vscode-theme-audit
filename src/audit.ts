// The checks of the audit: WCAG contrast of the text and of the syntax colors, the styles that carry a meaning
// (WCAG 1.4.1), the colors that must stay distinct with color blindness, and, in strict mode, the rules of 365 Day &
// Night. Ported from scripts/themes/audit.py and variety.py of 365 Day & Night, with the same results on its themes in
// strict mode; general mode measures each color where VS Code shows it.
// The minimum contrast of the terminal is ported from src/common/Color.ts of xterm.js 6.1.0-beta.337, which VS Code
// 1.147.0 uses. Copyright (c) The xterm.js authors. Licensed under the MIT License: see THIRD-PARTY-NOTICES.md.

import { contrast, parse } from './color.ts';
import { WorkbenchColors } from './colors.ts';
import type { ColorRegistry } from './colors.ts';
import { MAIN_ROLES, SYNTAX_CONTEXTS } from './contexts.ts';
import type { SyntaxContext } from './contexts.ts';
import { MINIMUMS, compose, differenceMinimum, dim, either, styleMinimum } from './details.ts';
import type { Area, AuditDetails, CheckDetails, DistinctionDetails, Minimum, OtherRole, ThemeSources, TokenRule, TracedColor } from './details.ts';
import { deltaE, deltaE2000, lab } from './difference.ts';
import { formatMeasure } from './presentation.ts';
import { SemanticTokenColors } from './semantic.ts';
import { ACHROMATOPSIA, MACHADO, VIEWS } from './simulation.ts';
import type { Deficiency, Simulation, View } from './simulation.ts';
import { FontStyle, TextMateTheme, traceStyle } from './textmate.ts';
import { THEME_TYPES, readColor } from './theme.ts';
import type { Theme, UiTheme } from './theme.ts';
import { ruleFinder, textMateRules, tokenRule } from './tokens.ts';
import { VSCODE_COLORS } from './vscode-colors.ts';

/** `pass` and `fail` for a measure; `missing` when a color is not there (a failure only in strict mode). */
export type CheckStatus = 'pass' | 'fail' | 'missing';

export interface Check {
  label: string;
  /** Contrast ratio, or ΔE; null for a style, or when a color is missing. */
  value: number | null;
  /** The minimum value, or the style expected ('italic'...). */
  minimum: number | string;
  status: CheckStatus;
  /** Measured for information: never a failure. */
  information?: true;
  /** The two colors measured, as shown: opaque, after composition on what is under them ('#RRGGBB'). */
  colors?: [string, string];
  /** Ignored by the configuration, with its reason: never a failure, still reported. */
  ignored?: string;
  /** In general mode, for a category of the syntax contexts: the context that gives the value, the weakest one. */
  context?: ContextName;
}

/** A syntax context (src/contexts.ts), as the report names it. */
export interface ContextName {
  language: SyntaxContext['language'];
  role: SyntaxContext['role'];
}

/** The color of a syntax context in general mode, as VS Code shows it in the editor. */
export interface SyntaxColor {
  category: SyntaxContext['category'];
  language: SyntaxContext['language'];
  role: SyntaxContext['role'];
  /** The TextMate scopes, outermost first. */
  scopes: string[];
  /** Its semantic token, `type.modifier`, which applies when the theme enables semantic colors. */
  semantic?: string;
  /** As the theme gives it, before a transparent color is composed. */
  color: string;
  /** The kind of rule that gives it, or `default` for the text color of the editor. */
  origin: 'tokenColors' | 'semanticTokenColors' | 'default';
  /** The selector of that rule. */
  selector?: string;
}

/** Two colors that must stay distinct, and their closest simulation for one vision. */
export interface Distinction {
  view: View;
  pair: [string, string];
  /** The smallest CIEDE2000 difference among the models of this vision. */
  deltaE2000: number;
  /** The model that gives it; null in normal vision. */
  model: string | null;
  /** CIE76 difference with the same model, for information. */
  cie76: number;
  /**
   * The two colors measured, as they show: opaque, a transparent one composed on the background where VS Code draws
   * it (for test results, the place where the pair is the closest). Not simulated.
   */
  colors: [string, string];
  /** In general mode, for two syntax categories: the two contexts that give the difference, in the same language. */
  contexts?: [ContextName, ContextName];
  status: 'pass' | 'fail';
  /** Ignored by the configuration, with its reason: never a failure, still reported. */
  ignored?: string;
}

export interface ThemeAudit {
  checks: Check[];
  distinctions: Distinction[];
  /** Syntax colors without any color (achromatopsia): information only, never a failure. */
  achromatopsia: Omit<Distinction, 'view' | 'model' | 'status'>[];
  /** In general mode: each syntax context once, with its color. */
  syntax?: SyntaxColor[];
}

export interface AuditOptions {
  /**
   * The rules of 365 Day & Night: every color that a check uses must be set by the theme (a missing color is a
   * failure, and a default of VS Code does not count), the main text needs 7:1, the styles of WCAG 1.4.1 are
   * required, the terminal is measured without the minimum contrast of VS Code, and the required keys and semantic
   * roles must be there. Some checks also keep a color, a background or a minimum of audit.py, where general mode
   * follows what VS Code shows: docs/checks.md gives each of them.
   */
  strict?: boolean;
  /** The registered colors: those of VS Code by default, plus those of the extension (extensionColors). */
  registry?: ColorRegistry;
}

/** CIEDE2000 difference under which two colors to tell apart count as confused (a project rule, not a standard). */
export const MIN_DELTA_E_2000 = 7;
/** The default of terminal.integrated.minimumContrastRatio in VS Code. */
export const TERMINAL_MINIMUM_CONTRAST = 4.5;

/** Relative luminance of xterm.js (rgb.relativeLuminance2), from 8-bit channels. */
function xtermLuminance(r: number, g: number, b: number): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return channel(r) * 0.2126 + channel(g) * 0.7152 + channel(b) * 0.0722;
}

function xtermContrast(l1: number, l2: number): number {
  return l1 < l2 ? (l2 + 0.05) / (l1 + 0.05) : (l1 + 0.05) / (l2 + 0.05);
}

type Channels = [number, number, number];

/** reduceLuminance and increaseLuminance of xterm.js: 10% darker or lighter at each step, until the ratio is met. */
function xtermStep(back: Channels, fore: Channels, ratio: number, lighter: boolean): Channels {
  const backL = xtermLuminance(...back);
  let [r, g, b] = fore;
  let ratioNow = xtermContrast(xtermLuminance(r, g, b), backL);
  while (ratioNow < ratio && (lighter ? r < 0xFF || g < 0xFF || b < 0xFF : r > 0 || g > 0 || b > 0)) {
    if (lighter) {
      r = Math.min(0xFF, r + Math.ceil((255 - r) * 0.1));
      g = Math.min(0xFF, g + Math.ceil((255 - g) * 0.1));
      b = Math.min(0xFF, b + Math.ceil((255 - b) * 0.1));
    } else {
      r -= Math.max(0, Math.ceil(r * 0.1));
      g -= Math.max(0, Math.ceil(g * 0.1));
      b -= Math.max(0, Math.ceil(b * 0.1));
    }
    ratioNow = xtermContrast(xtermLuminance(r, g, b), backL);
  }
  return [r, g, b];
}

/**
 * The color that the terminal of VS Code shows for a text on its background: xterm.js changes the color of each
 * character until it reaches the minimum contrast (rgba.ensureContrastRatio): darker when the text is darker than
 * the background, lighter otherwise, and the other way when that is not enough. Both colors are opaque.
 */
export function terminalColor(foreground: string, background: string, ratio = TERMINAL_MINIMUM_CONTRAST): string {
  const channels = (color: string): Channels => {
    const hex = color.slice(1);
    const full = hex.length <= 4 ? hex.replace(/./g, '$&$&') : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Channels;
  };
  const back = channels(background);
  const fore = channels(foreground);
  const backL = xtermLuminance(...back);
  const foreL = xtermLuminance(...fore);
  if (xtermContrast(backL, foreL) >= ratio) return foreground;
  const ratioOf = (c: Channels) => xtermContrast(backL, xtermLuminance(...c));
  const first = xtermStep(back, fore, ratio, foreL >= backL);
  if (ratioOf(first) >= ratio) return toHexChannels(first);
  const second = xtermStep(back, fore, ratio, foreL < backL);
  return toHexChannels(ratioOf(first) > ratioOf(second) ? first : second);
}

function toHexChannels(channels: Channels): string {
  return '#' + channels.map((v) => v.toString(16).padStart(2, '0').toUpperCase()).join('');
}

/** A representative TextMate scope for each syntax category. */
export const TOKEN_PROBES: Readonly<Record<string, string>> = {
  'comment': 'comment', 'keyword': 'keyword', 'function': 'entity.name.function', 'string': 'string',
  'number': 'constant.numeric', 'class': 'entity.name.class', 'variable': 'variable', 'operator': 'keyword.operator',
  'punctuation': 'punctuation', 'tag': 'entity.name.tag', 'attribute': 'entity.other.attribute-name',
  'regex': 'string.regexp', 'JSON key': 'support.type.property-name.json', 'invalid': 'invalid',
};
/** The syntax categories that must stay distinct from each other, color blindness included. */
export const DISTINCT_TOKENS = ['keyword', 'function', 'string', 'number', 'class', 'comment', 'variable'] as const;
/** WCAG 2.2, criterion 1.4.1 (use of color): these styles carry a meaning that must not rely on color alone. */
const REQUIRED_STYLES = [
  ['comment in italic', 'comment', 'italic'],
  ['invalid code underlined', 'invalid', 'underline'],
  ['deprecated code struck through', 'invalid.deprecated', 'strikethrough'],
  ['link underlined', 'markup.underline.link', 'underline'],
  ['Markdown heading in bold', 'markup.heading', 'bold'],
  ['Markdown bold in bold', 'markup.bold', 'bold'],
  ['Markdown italic in italic', 'markup.italic', 'italic'],
] as const;
const FONT_STYLES = { italic: FontStyle.Italic, bold: FontStyle.Bold, underline: FontStyle.Underline, strikethrough: FontStyle.Strikethrough } as const;
const ALERT_KEYS: Readonly<Record<string, string>> = {
  'error': 'editorError.foreground', 'warning': 'editorWarning.foreground', 'info': 'editorInfo.foreground',
  'added': 'editorGutter.addedBackground', 'modified': 'editorGutter.modifiedBackground',
  'deleted': 'editorGutter.deletedBackground',
};
const DISTINCT_ALERTS: readonly [string, string][] = [
  ['error', 'warning'], ['error', 'info'], ['added', 'deleted'], ['added', 'modified'], ['modified', 'deleted'],
];
const GRAPH_LINES = [1, 2, 3, 4, 5].map((i) => `Git graph ${String(i)}`);
/** The pairs of alerts, of test results and of Git graph lines to tell apart. */
const ALERT_PAIRS: readonly [string, string][] = [...DISTINCT_ALERTS, ['test passed', 'test failed'], ...combinations(GRAPH_LINES)];
/**
 * Every pair of colors to tell apart, 37. A pair is measured only when both of its colors exist: the reports count
 * the others as not measured, rather than distinct.
 */
export const DISTINCT_PAIRS: readonly [string, string][] = [...combinations(DISTINCT_TOKENS), ...ALERT_PAIRS];
/** Rule of 365 Day & Night: semantic token rules that every theme must set. */
export const SEMANTIC_ROLES = [
  'variable.readonly', 'parameter', 'function', 'method', 'class', 'enum', 'interface', 'namespace',
  'typeParameter', 'enumMember', 'property', 'variable.defaultLibrary', 'keyword', 'comment.documentation',
] as const;
/** Rule of 365 Day & Night: recent surfaces, whose defaults in VS Code ignore the theme, must be set. */
export const PRIORITY_KEYS: readonly string[] = [
  'chat.slashCommandBackground', 'chat.slashCommandForeground', 'chat.avatarBackground', 'chat.editedFileForeground',
  'chat.linesAddedForeground', 'chat.linesRemovedForeground', 'chat.checkpointSeparator',
  'testing.iconPassed', 'testing.iconFailed', 'testing.iconErrored', 'testing.iconQueued', 'testing.iconSkipped',
  'testing.iconUnset', 'testing.runAction',
  'scmGraph.foreground1', 'scmGraph.foreground2', 'scmGraph.foreground3', 'scmGraph.foreground4', 'scmGraph.foreground5',
  'scmGraph.historyItemRefColor', 'scmGraph.historyItemRemoteRefColor', 'scmGraph.historyItemBaseRefColor',
  'scmGraph.historyItemHoverAdditionsForeground', 'scmGraph.historyItemHoverDeletionsForeground',
  'mergeEditor.change.background', 'mergeEditor.change.word.background', 'mergeEditor.changeBase.background',
  'mergeEditor.changeBase.word.background', 'mergeEditor.conflictingLines.background',
  'mergeEditor.conflict.unhandledFocused.border', 'mergeEditor.conflict.handledFocused.border',
  'multiDiffEditor.headerBackground',
  ...['class', 'constructor', 'enumerator', 'enumeratorMember', 'event', 'field', 'function', 'interface', 'method',
    'variable'].map((kind) => `symbolIcon.${kind}Foreground`),
];
/** The color that 365 Day & Night contributes for its status bar button. */
const STATUS_BAR_BUTTON = '365DayNight.statusBarButton';
/**
 * Colors that a view replaces in its own code when the key has no color: the terminal takes the background of the
 * panel (xtermTerminal.ts), and the cells of a notebook show the editor background in high contrast, where these
 * keys have no default. In the Modern UI, a text without a color has the one of the interface, and a strip of tabs
 * without a background shows the one of the editor.
 */
const VIEW_FALLBACKS: Readonly<Record<string, string>> = {
  'terminal.background': 'panel.background',
  'notebook.cellEditorBackground': 'editor.background',
  'notebook.editorBackground': 'editor.background',
  'surface.foreground': 'foreground',
  'editorGroupHeader.connectedTabsBackground': 'editor.background',
};

/**
 * The colors the checks read, each with where it comes from: in strict mode, those that the theme sets; otherwise,
 * those that VS Code shows.
 */
class Colors {
  readonly strict: boolean;
  private readonly theme: Theme;
  private readonly workbench: WorkbenchColors;
  private readonly sources: ThemeSources | undefined;
  private readonly traced = new Map<string, TracedColor>();

  constructor(theme: Theme, uiTheme: UiTheme, strict: boolean, registry: ColorRegistry, sources?: ThemeSources) {
    this.theme = theme;
    this.strict = strict;
    this.workbench = new WorkbenchColors(theme, uiTheme, registry);
    this.sources = sources;
  }

  /** The color of a key, or the fallback when it has none. */
  get(key: string, fallback?: TracedColor): TracedColor {
    const color = this.strict ? this.set(key) ?? { color: undefined, source: { kind: 'key', key, origin: 'unset' } } : this.known(key);
    return fallback === undefined ? color : either(color, fallback);
  }

  /** The color that VS Code shows for a key, from the theme or derived from it, with the fallbacks of the views. */
  shown(key: string): TracedColor {
    const color = (this.strict ? this.set(key) : undefined) ?? this.known(key);
    const fallback = VIEW_FALLBACKS[key];
    return color.color !== undefined || fallback === undefined ? color : either(color, this.shown(fallback), 'vscode');
  }

  /** The color that the theme sets, as it writes it. */
  private set(key: string): TracedColor | undefined {
    const color = this.theme.colors[key];
    return color === undefined ? undefined : { color, source: { kind: 'key', key, origin: 'theme', ...this.sources?.colors.get(key) } };
  }

  /** The color of the theme, or the default of VS Code or of the extension with the keys that it reads. */
  private known(key: string): TracedColor {
    const found = this.traced.get(key);
    if (found) return found;
    const { color, origin, from } = this.workbench.get(key);
    const contributed = origin !== 'theme' && this.workbench.registry[key] !== VSCODE_COLORS[key];
    const traced: TracedColor = {
      color,
      source: {
        kind: 'key', key, origin,
        ...(origin === 'theme' ? this.sources?.colors.get(key) : {}),
        ...(contributed ? { contributed } : {}),
        ...(from.length > 0 ? { reads: from.map((name) => this.known(name)) } : {}),
      },
    };
    this.traced.set(key, traced);
    return traced;
  }

  /** Keys with a prefix: those that the theme sets in strict mode, otherwise also those that VS Code knows. */
  keys(prefix: string, registry: ColorRegistry): string[] {
    const keys = new Set(Object.keys(this.theme.colors).filter((key) => key.startsWith(prefix)));
    if (!this.strict) for (const key of Object.keys(registry)) if (key.startsWith(prefix)) keys.add(key);
    return [...keys].sort();
  }
}

/** The color of each syntax category. In strict mode, a category that no rule colors has none, except variables. */
export function tokenColors(theme: Theme, uiTheme: UiTheme, strict = false): Map<string, string> {
  const found = new Map<string, string>();
  for (const [label, { color }] of syntaxColors(theme, uiTheme, strict).tokens) if (color !== undefined) found.set(label, color);
  return found;
}

/** The syntax of a theme: the color of each category, and the style of a scope, with the rules that set them. */
interface Syntax {
  /** Every category of TOKEN_PROBES; in strict mode, without color for those that no rule colors. */
  tokens: Map<string, TracedColor>;
  /** The flags of FontStyle of a scope, and the rule that sets them. */
  style: (scope: string) => { fontStyle: number; rule: ReturnType<ReturnType<typeof ruleFinder>> };
  /** In general mode, each syntax context with its color; empty in strict mode. */
  contexts: ContextColor[];
}

interface ContextColor {
  context: SyntaxContext;
  color: TracedColor & { color: string };
}

function syntaxColors(theme: Theme, uiTheme: UiTheme, strict: boolean, sources?: ThemeSources): Syntax {
  const textMate = new TextMateTheme(textMateRules(theme, THEME_TYPES[uiTheme]));
  const find = ruleFinder(theme, sources);
  // The text color of the editor as vscode-textmate receives it, without the colors of the extension
  const editor = new Colors(theme, uiTheme, strict, VSCODE_COLORS, sources);
  const tokens = new Map<string, TracedColor>();
  const textColor = (scope: string) => either({ color: undefined, source: { kind: 'token', scope } }, editor.shown('editor.foreground'), 'vscode').source;
  for (const [label, scope] of Object.entries(TOKEN_PROBES)) {
    const { foreground, setBy } = traceStyle(textMate, [scope]);
    const rule = find(setBy.foreground);
    const uncolored: TracedColor = { color: undefined, source: { kind: 'token', scope } };
    // A rule with an empty scope gives the default color of every scope: strict mode does not count it
    if (strict && (setBy.foreground === null || setBy.foreground.scope === '')) tokens.set(label, uncolored);
    else if (rule) tokens.set(label, { color: foreground, source: { kind: 'token', scope, rule } });
    else tokens.set(label, { color: foreground, source: textColor(scope) });
  }
  const variable = tokens.get('variable');
  if (strict && variable && variable.color === undefined) {
    tokens.delete('variable');
    tokens.set('variable', either(variable, editor.get('editor.foreground')));
  }
  // General mode: the color of each syntax context, then its semantic color when the theme enables them, as VS Code
  // merges them (decision 5)
  const contexts: ContextColor[] = [];
  const semantic = strict ? undefined : new SemanticTokenColors(theme, uiTheme);
  const rules = semanticColors(theme);
  for (const context of semantic ? SYNTAX_CONTEXTS : []) {
    const scope = context.scopes.join(' ');
    const { foreground, setBy } = traceStyle(textMate, context.scopes);
    const rule = find(setBy.foreground);
    let color: ContextColor['color'] = { color: foreground, source: rule ? { kind: 'token', scope, rule } : textColor(scope) };
    const traced = context.semantic && semantic?.traced(context.semantic.type, context.semantic.modifiers, context.language);
    const origin = traced ? traced.foreground : undefined;
    if (traced && traced.style.foreground !== undefined && origin) {
      color = {
        color: traced.style.foreground,
        source: origin.kind === 'token'
          ? { kind: 'token', scope: origin.scopes.join(' '), rule: tokenRule(theme, origin.rule, origin.selector, sources) }
          : rules.get(origin.selector)?.source ?? { kind: 'semantic', selector: origin.selector },
      };
    }
    contexts.push({ context, color });
  }
  return {
    tokens,
    style: (scope) => {
      const { fontStyle, setBy } = traceStyle(textMate, [scope]);
      return { fontStyle, rule: find(setBy.fontStyle) };
    },
    contexts,
  };
}

/** A syntax context as the report names it. */
const contextName = ({ language, role }: SyntaxContext): ContextName => ({ language, role });

/** Two contexts that VS Code shows alike whatever the theme: the same scopes and the same semantic token. */
const sameCode = (a: SyntaxContext, b: SyntaxContext) => a.scopes.join(' ') === b.scopes.join(' ') && JSON.stringify(a.semantic) === JSON.stringify(b.semantic);

/** The JSON report of the syntax contexts: each one once, with its color and the rule that gives it. */
function syntaxField(contexts: readonly ContextColor[]): SyntaxColor[] {
  return contexts.map(({ context: { category, language, role, scopes, semantic }, color: { color, source } }) => ({
    category, language, role, scopes: [...scopes],
    ...(semantic ? { semantic: [semantic.type, ...semantic.modifiers].join('.') } : {}),
    color: color.toUpperCase(),
    ...(source.kind === 'semantic' ? { origin: 'semanticTokenColors' as const, selector: source.selector }
      : source.kind === 'token' && source.rule ? { origin: 'tokenColors' as const, selector: source.rule.selector } : { origin: 'default' as const }),
  }));
}

/** The semantic rules of a theme with their color, the last rule of a selector winning (as in a JSON object). */
function semanticColors(theme: Theme): Map<string, TracedColor> {
  const found = new Map<string, TracedColor>();
  for (const { selector, style, file } of theme.semanticTokenColors) {
    found.delete(selector);
    if (typeof style !== 'string' && (typeof style !== 'object' || style === null)) continue;
    const written = typeof style === 'string' ? style : (style as { foreground?: unknown }).foreground;
    const color = typeof written === 'string' ? readColor(written, file, selector, []) : undefined;
    const index = theme.files.indexOf(file);
    found.set(selector, {
      color,
      source: { kind: 'semantic', selector, ...(index < 0 ? {} : { file: index }), ...(typeof written === 'string' && written !== color ? { written } : {}) },
    });
  }
  return found;
}

/** The checks of one theme. */
export function auditTheme(theme: Theme, uiTheme: UiTheme, options: AuditOptions = {}): ThemeAudit {
  return auditWithDetails(theme, uiTheme, options).audit;
}

/** A result and its details, created together: separate() keeps them at the same index of two lists. */
interface Entry<Result, Details> {
  result: Result;
  details: Details;
}

function separate<Result, Details>(entries: readonly Entry<Result, Details>[]): [Result[], Details[]] {
  return [entries.map((entry) => entry.result), entries.map((entry) => entry.details)];
}

/** auditTheme(), with the details of each result, from the same measures. `sources` gives the files of the theme. */
export function auditWithDetails(theme: Theme, uiTheme: UiTheme, options: AuditOptions = {}, sources?: ThemeSources): { audit: ThemeAudit; details: AuditDetails } {
  const strict = options.strict === true;
  const registry = options.registry ?? VSCODE_COLORS;
  const syntax = syntaxColors(theme, uiTheme, strict, sources);
  const colors = new Colors(theme, uiTheme, strict, registry, sources);
  const distinct = distinctColors(colors, syntax.tokens, syntax.contexts);
  const syntaxPairs: SyntaxPairs = strict
    ? (models) => closest(distinct.syntax, combinations([...distinct.syntax.keys()]), models)
    : (models) => contextPairs(distinct.syntax, syntax.contexts, models);
  const [checkResults, checkDetails] = separate(checks(theme, uiTheme, colors, registry, syntax));
  const [distinctionResults, distinctionDetails] = separate(distinctions(syntaxPairs, distinct.alerts));
  const [achromatopsia, achromatopsiaDetails] = separate(syntaxPairs({ '': ACHROMATOPSIA }));
  return {
    audit: {
      checks: checkResults,
      distinctions: distinctionResults,
      achromatopsia: achromatopsia.map(({ pair, deltaE2000, cie76, colors: measured, contexts }) => ({ pair, deltaE2000, cie76, colors: measured, ...(contexts ? { contexts } : {}) })),
      ...(strict ? {} : { syntax: syntaxField(syntax.contexts) }),
    },
    details: {
      checks: checkDetails,
      distinctions: distinctionDetails,
      achromatopsia: achromatopsiaDetails.map((details) => ({ ...details, minimum: differenceMinimum(MIN_DELTA_E_2000, true) })),
      ...(strict ? {} : { otherRoles: otherRoles(distinct.syntax, syntax.contexts) }),
    },
  };
}

function checks(theme: Theme, uiTheme: UiTheme, colors: Colors, registry: ColorRegistry, syntax: Syntax): Entry<Check, CheckDetails>[] {
  const { strict } = colors;
  const { tokens } = syntax;
  const hc = uiTheme === 'hc-black' || uiTheme === 'hc-light';
  const light = uiTheme === 'vs' || uiTheme === 'hc-light';
  const g = (key: string, fallback?: TracedColor) => colors.get(key, fallback);
  const r = (key: string) => colors.shown(key);
  // The second key is read only when the first one has no color: its default may be one that cannot be resolved
  const firstOf = (key: string, other: string) => {
    const color = g(key);
    return color.color === undefined ? either(color, g(other)) : color;
  };
  const bg = g('editor.background');
  const rows: Entry<Check, CheckDetails>[] = [];
  let area: Area = 'editor';
  if (bg.color === undefined) {
    return [{
      result: { label: 'editor.background', value: null, minimum: 0, status: 'missing' },
      details: { area, measure: 'presence', minimum: MINIMUMS.editorBackground, key: 'editor.background' },
    }];
  }

  const chk = (label: string, fg: TracedColor, back: TracedColor, rule: Minimum & { value: number }) => {
    // In high contrast, all text needs 7:1 (WCAG AAA), the text of the interface too. The only exception: the selected
    // text of the debug console keeps its color on the selection (consoleSelectedText)
    const minimum = hc && rule === MINIMUMS.text ? MINIMUMS.textHighContrast : rule;
    const information = minimum.policy === 'information' ? { information: true as const } : {};
    if (fg.color === undefined || back.color === undefined) {
      rows.push({ result: { label, value: null, minimum: minimum.value, status: 'missing', ...information }, details: { area, measure: 'contrast', minimum, colors: [fg, back] } });
      return;
    }
    const under = opaque(back, bg);
    const top = opaque(fg, under);
    const ratio = contrast(top.color, under.color);
    rows.push({
      result: { label, value: ratio, minimum: minimum.value, status: ratio >= minimum.value ? 'pass' : 'fail', colors: [top.color.toUpperCase(), under.color.toUpperCase()], ...information },
      details: { area, measure: 'contrast', minimum, colors: [top, under] },
    });
  };
  const onBg = (color: TracedColor) => compose(color, bg);
  // A background of the window as it shows: a transparent one is on the editor background, before what is on it. Strict
  // mode ignores its transparency under a selection, as audit.py does
  const behind = (color: TracedColor) => (strict ? color : onBg(color));
  const token = (label: string): TracedColor => tokens.get(label) ?? { color: undefined, source: { kind: 'token', scope: TOKEN_PROBES[label] ?? label } };
  // General mode: a category of the syntax contexts has the ratio of its weakest context, the first one on a tie
  // (decision 3). The other categories, and strict mode, measure one scope
  const syntaxCheck = (label: string, category: string, back: TracedColor, rule: Minimum & { value: number }) => {
    const own = syntax.contexts.filter(({ context }) => context.category === category);
    if (own.length === 0 || back.color === undefined) {
      chk(label, token(category), back, rule);
      return;
    }
    const under = opaque(back, bg);
    const measured = own.map(({ context, color }) => ({ context, color, value: contrast(opaque(color, under).color, under.color) }));
    const lowest = measured.reduce((low, next) => (next.value < low.value ? next : low));
    chk(label, lowest.color, back, rule);
    const row = rows.at(-1);
    if (row?.details.measure !== 'contrast') return;
    row.result.context = contextName(lowest.context);
    row.details.contexts = measured.map(({ context, value }) => ({ context, value }));
  };

  const { text: aa, nonText } = MINIMUMS;
  const text = hc ? MINIMUMS.textHighContrast : aa;
  // The main text: 7:1 (WCAG AAA) is a rule of 365 Day & Night; otherwise WCAG AA, and 7:1 in high contrast
  const main = hc ? MINIMUMS.textHighContrast : strict ? MINIMUMS.textStrict : aa;
  const sel = g('editor.selectionBackground');
  const tbg = strict ? g('terminal.background', g('panel.background')) : behind(r('terminal.background'));
  const tsel = g('terminal.selectionBackground');
  const wsel = g('selection.background');
  const onTerminal = (color: TracedColor) => compose(color, tbg);
  // The text of the terminal as VS Code shows it, with its minimum contrast, on its background or on a selection.
  // Strict mode measures the theme colors
  const terminalText = (color: TracedColor, on: TracedColor): TracedColor => {
    if (strict || color.color === undefined || on.color === undefined) return color;
    const under = opaque(on, bg);
    const top = opaque(color, under);
    const adjusted = terminalColor(top.color, under.color);
    return adjusted === top.color ? top : { color: adjusted, source: { kind: 'terminal', color: top, on: under, minimum: TERMINAL_MINIMUM_CONTRAST } };
  };

  // Editor
  chk('Editor: text / background', g('editor.foreground'), bg, main);
  chk('Editor: text / current line', g('editor.foreground'), g('editor.lineHighlightBackground', bg), main);
  chk('Editor: selection visible on the background', onBg(sel), bg, hc ? MINIMUMS.selectionVisibleHighContrast : MINIMUMS.selectionVisible);
  chk('Editor: selected text', hc ? g('editor.selectionForeground') : g('editor.foreground'), sel, aa);
  const isel = g('editor.inactiveSelectionBackground');
  chk('Editor: inactive selection visible', onBg(isel), bg, MINIMUMS.inactiveSelectionVisible);
  // A high contrast theme draws selected text in editor.selectionForeground whether or not the editor has the focus
  // (viewLine.ts, selections.ts); only the background follows the focus (selections.css). Strict mode keeps the
  // editor foreground, as audit.py does
  chk('Editor: text / inactive selection', hc && !strict ? g('editor.selectionForeground') : g('editor.foreground'), isel, aa);
  const line = onBg(g('editor.lineHighlightBackground', bg));
  chk('Editor: selection distinct from the current line', onBg(sel), line, MINIMUMS.selectionOnLine);
  // The text found has the color that the theme gives to the matches (findWidget.ts). Otherwise it keeps its syntax
  // color: the text color of the editor is measured there, and not each syntax color
  const found = (key: string) => (strict ? g('editor.foreground') : firstOf(key, 'editor.foreground'));
  chk('Find: text / current match', found('editor.findMatchForeground'), g('editor.findMatchBackground'), aa);
  chk('Find: border of the current match', g('editor.findMatchBorder'), bg, nonText);
  chk('Find: text / other matches', found('editor.findMatchHighlightForeground'), g('editor.findMatchHighlightBackground'), aa);
  chk('Occurrences: border', firstOf('editor.selectionHighlightBorder', 'editor.wordHighlightBorder'), bg, hc ? MINIMUMS.occurrencesHighContrast : MINIMUMS.occurrences);
  // The gutter has its own background (margin.css), under the line numbers, the changes and the icon that runs a test
  const gutter = strict ? bg : behind(g('editorGutter.background'));
  chk('Line numbers', g('editorLineNumber.foreground'), gutter, aa);
  chk('Active line number', g('editorLineNumber.activeForeground'), gutter, text);
  chk('Cursor', g('editorCursor.foreground'), bg, nonText);
  for (const key of ['editorError.foreground', 'editorWarning.foreground', 'editorInfo.foreground',
    'editorGutter.addedBackground', 'editorGutter.modifiedBackground', 'editorGutter.deletedBackground']) {
    chk(`Indicator ${key}`, g(key), key.startsWith('editorGutter.') ? gutter : bg, nonText);
  }
  for (const i of [1, 2, 3]) chk(`Bracket pair ${String(i)}`, g(`editorBracketHighlight.foreground${String(i)}`), bg, text);
  chk('Focus indicator', g('focusBorder'), bg, nonText);

  // Terminal
  area = 'terminal';
  chk('Terminal: text / background', terminalText(g('terminal.foreground'), tbg), tbg, main);
  chk('Terminal: selection visible', onTerminal(tsel), tbg, hc ? MINIMUMS.selectionVisibleHighContrast : MINIMUMS.selectionVisible);
  chk('Terminal: selected text', terminalText(firstOf('terminal.selectionForeground', 'terminal.foreground'), onTerminal(tsel)), onTerminal(tsel), aa);
  const tisel = g('terminal.inactiveSelectionBackground');
  chk('Terminal: inactive selection visible', onTerminal(tisel), tbg, MINIMUMS.inactiveSelectionVisible);
  for (const key of colors.keys('terminal.ansi', registry)) {
    const name = key.slice('terminal.ansi'.length);
    // Black on a dark theme and white on a light theme are meant for the opposite background
    if ((light && !hc && (name === 'White' || name === 'BrightWhite')) || (!light && name === 'Black')) continue;
    chk(`Terminal ANSI ${name}`, terminalText(g(key), tbg), tbg, name.endsWith('Black') ? MINIMUMS.ansiBlack : text);
  }

  // Debug console: a view of the panel (debug.contribution.ts, viewPane.ts). A text without a color of its own has the
  // one that the Modern UI gives to the panel (floatingPanels.css), and each text keeps its color on the selection.
  // Strict mode measures it as in the terminal
  area = 'debug';
  const dbg = strict ? tbg : behind(g('panel.background'));
  const onConsole = compose(wsel, dbg);
  chk('Debug console: selection visible', onConsole, dbg, hc ? MINIMUMS.consoleSelectionVisibleHighContrast : MINIMUMS.selectionVisible);
  for (const key of [strict ? 'terminal.foreground' : 'surface.foreground', 'debugConsole.infoForeground', 'debugConsole.warningForeground',
    'debugConsole.errorForeground', 'debugConsole.sourceForeground']) {
    const name = key.split('.').at(-1) ?? key;
    const color = strict ? g(key) : r(key);
    chk(`Debug console: ${name}`, color, dbg, text);
    chk(`Debug console: ${name} selected`, color, onConsole, hc ? MINIMUMS.consoleSelectedText : aa);
  }

  // Interface
  area = 'workbench';
  const side = behind(g('sideBar.background', bg));
  // A selected file keeps the color of its Git state when its list does not have the focus: it must stay visible on the
  // selection. In a focused list, the color of the selection replaces it (iconlabel.css): strict mode measures it there
  const gitSelection = strict ? 'list.activeSelectionBackground' : 'list.inactiveSelectionBackground';
  const pairs: [string, string, Minimum & { value: number }][] = [
    ['sideBar.foreground', 'sideBar.background', main],
    ['list.activeSelectionForeground', 'list.activeSelectionBackground', text],
    ['list.inactiveSelectionForeground', 'list.inactiveSelectionBackground', text],
    ['list.hoverForeground', 'list.hoverBackground', text],
    ['list.highlightForeground', 'sideBar.background', aa],
    ['sideBarSectionHeader.foreground', 'sideBarSectionHeader.background', text],
    ['activityBar.foreground', 'activityBar.background', text],
    ['activityBar.inactiveForeground', 'activityBar.background', aa],
    ['activityBarBadge.foreground', 'activityBarBadge.background', aa],
    ['badge.foreground', 'badge.background', aa],
    ['statusBar.foreground', 'statusBar.background', text],
    ['statusBar.debuggingForeground', 'statusBar.debuggingBackground', aa],
    ['statusBarItem.remoteForeground', 'statusBarItem.remoteBackground', aa],
    ['statusBarItem.prominentForeground', 'statusBarItem.prominentBackground', aa],
    ['statusBarItem.prominentForeground', 'statusBarItem.prominentHoverBackground', aa],
    ['titleBar.activeForeground', 'titleBar.activeBackground', text],
    ['titleBar.inactiveForeground', 'titleBar.inactiveBackground', aa],
    ['tab.activeForeground', 'tab.activeBackground', text],
    ['tab.inactiveForeground', 'tab.inactiveBackground', aa],
    ['tab.unfocusedActiveForeground', 'tab.unfocusedActiveBackground', aa],
    ['panelTitle.activeForeground', 'panel.background', text],
    ['panelTitle.inactiveForeground', 'panel.background', aa],
    ['button.foreground', 'button.background', aa],
    ['button.foreground', 'button.hoverBackground', aa],
    ['button.secondaryForeground', 'button.secondaryBackground', aa],
    ['button.secondaryForeground', 'button.secondaryHoverBackground', aa],
    ['input.foreground', 'input.background', text],
    ['input.placeholderForeground', 'input.background', aa],
    ['dropdown.foreground', 'dropdown.background', text],
    ['editorWidget.foreground', 'editorWidget.background', text],
    ['editorSuggestWidget.foreground', 'editorSuggestWidget.background', text],
    ['editorSuggestWidget.selectedForeground', 'editorSuggestWidget.selectedBackground', text],
    ['editorSuggestWidget.highlightForeground', 'editorSuggestWidget.background', aa],
    ['editorHoverWidget.foreground', 'editorHoverWidget.background', text],
    ['notifications.foreground', 'notifications.background', text],
    ['quickInput.foreground', 'quickInput.background', text],
    ['quickInputList.focusForeground', 'quickInputList.focusBackground', text],
    ['menu.foreground', 'menu.background', text],
    ['menu.selectionForeground', 'menu.selectionBackground', text],
    ['peekViewResult.selectionForeground', 'peekViewResult.selectionBackground', text],
    ['peekViewTitleLabel.foreground', 'peekViewTitle.background', text],
    ['breadcrumb.foreground', 'breadcrumb.background', aa],
    ['textLink.foreground', 'editor.background', aa],
    ['textPreformat.foreground', 'textCodeBlock.background', aa],
    ['inputValidation.errorForeground', 'inputValidation.errorBackground', aa],
    ['descriptionForeground', 'sideBar.background', aa],
    ['gitDecoration.modifiedResourceForeground', 'sideBar.background', aa],
    ['gitDecoration.addedResourceForeground', 'sideBar.background', aa],
    ['gitDecoration.deletedResourceForeground', 'sideBar.background', aa],
    ['gitDecoration.untrackedResourceForeground', 'sideBar.background', aa],
    ['gitDecoration.conflictingResourceForeground', 'sideBar.background', aa],
    ['gitDecoration.ignoredResourceForeground', 'sideBar.background', MINIMUMS.gitIgnored],
    ['gitDecoration.modifiedResourceForeground', gitSelection, MINIMUMS.gitSelected],
    ['gitDecoration.addedResourceForeground', gitSelection, MINIMUMS.gitSelected],
    ['gitDecoration.deletedResourceForeground', gitSelection, MINIMUMS.gitSelected],
    ['gitDecoration.untrackedResourceForeground', gitSelection, MINIMUMS.gitSelected],
    ['gitDecoration.conflictingResourceForeground', gitSelection, MINIMUMS.gitSelected],
    ['list.errorForeground', 'sideBar.background', aa],
    ['list.warningForeground', 'sideBar.background', aa],
    ['settings.headerForeground', 'editor.background', text],
    ['keybindingLabel.foreground', 'keybindingLabel.background', text],
  ];
  const modern = strict ? undefined : modernUI(r, bg, hc);
  for (const [fgKey, bgKey, minimum] of pairs) {
    area = fgKey.startsWith('gitDecoration.') ? 'git' : 'workbench';
    const label = `${fgKey} / ${bgKey}`;
    const replaced = modern?.get(label);
    if (replaced !== undefined) {
      if (replaced !== null) chk(...replaced);
      continue;
    }
    const back = g(bgKey);
    chk(label, g(fgKey), back.color?.length === 9 ? compose(back, bgKey.startsWith('list') ? side : bg) : back, minimum);
  }
  area = 'workbench';

  // Rule of 365 Day & Night: the button of its extension in the status bar, readable and distinct from the bar text
  if (strict) {
    const button = g(STATUS_BAR_BUTTON);
    chk('Status bar button / status bar', button, g('statusBar.background'), text);
    const barText = g('statusBar.foreground');
    if (button.color !== undefined && barText.color !== undefined) {
      const distance = deltaE(button.color, barText.color);
      const minimum = MINIMUMS.buttonDifference;
      rows.push({
        result: {
          label: 'Status bar button distinct from the status bar text', value: distance, minimum: minimum.value,
          status: distance >= minimum.value ? 'pass' : 'fail', colors: [button.color.toUpperCase(), barText.color.toUpperCase()],
        },
        details: { area, measure: 'difference', metric: 'CIE76', minimum, colors: [button, barText] },
      });
    }
    // Recent surfaces: keys whose defaults in VS Code ignore the theme must be set
    for (const key of PRIORITY_KEYS) {
      if (theme.colors[key] !== undefined) continue;
      rows.push({
        result: { label: `Required key: ${key}`, value: null, minimum: 0, status: 'missing' },
        details: { area, measure: 'presence', minimum: MINIMUMS.requiredKey, key },
      });
    }
  }

  // Chat
  area = 'chat';
  chk('Chat: slash command / its background', g('chat.slashCommandForeground'), g('chat.slashCommandBackground'), aa);
  chk('Chat: avatar', g('chat.avatarForeground'), g('chat.avatarBackground'), text);
  for (const key of ['chat.editedFileForeground', 'chat.linesAddedForeground', 'chat.linesRemovedForeground']) {
    chk(`Chat: ${key} / side bar`, g(key), side, aa);
  }
  chk('Inline chat: text', r('inlineChat.foreground'), r('inlineChat.background'), text);
  chk('Inline chat: placeholder', r('inlineChatInput.placeholderForeground'), r('inlineChatInput.background'), aa);
  // Testing: result icons in the explorer, run icon in the gutter
  area = 'testing';
  for (const key of ['testing.iconPassed', 'testing.iconFailed', 'testing.iconErrored', 'testing.iconQueued',
    'testing.iconSkipped', 'testing.iconUnset']) {
    chk(`Testing: ${key} / side bar`, g(key), side, nonText);
  }
  chk('Testing: testing.runAction / editor', g('testing.runAction'), gutter, nonText);
  // Notebooks: the text and the syntax stay readable on the background of the cells
  area = 'notebook';
  const cell = r('notebook.cellEditorBackground');
  chk('Notebook: text / cell', g('editor.foreground'), cell, main);
  for (const label of DISTINCT_TOKENS) syntaxCheck(`Notebook: token ${label} / cell`, label, cell, text);
  chk('Notebook: border of the focused cell', r('notebook.focusedCellBorder'), r('notebook.editorBackground'), nonText);
  // Merge editor and multi-diff editor
  area = 'git';
  for (const key of ['mergeEditor.change.background', 'mergeEditor.change.word.background', 'mergeEditor.changeBase.background',
    'mergeEditor.changeBase.word.background', 'mergeEditor.conflictingLines.background']) {
    chk(`Merge: text / ${key}`, g('editor.foreground'), onBg(g(key)), text);
  }
  chk('Merge: unhandled conflict', g('mergeEditor.conflict.unhandledFocused.border'), bg, nonText);
  chk('Merge: handled conflict', g('mergeEditor.conflict.handledFocused.border'), bg, nonText);
  chk('Multi-diff: text / header', g('foreground'), g('multiDiffEditor.headerBackground'), text);
  // Symbol icons: outline (side bar) and suggestions
  area = 'workbench';
  for (const key of colors.keys('symbolIcon.', registry)) {
    chk(`Symbol: ${key} / side bar`, g(key), side, nonText);
    chk(`Symbol: ${key} / suggestions`, g(key), g('editorSuggestWidget.background'), nonText);
  }
  // Git graph
  area = 'git';
  for (const i of [1, 2, 3, 4, 5]) chk(`Git graph: line ${String(i)}`, g(`scmGraph.foreground${String(i)}`), side, nonText);
  for (const key of ['scmGraph.historyItemRefColor', 'scmGraph.historyItemRemoteRefColor', 'scmGraph.historyItemBaseRefColor']) {
    chk(`Git graph: ${key}`, g(key), side, nonText);
  }
  for (const key of ['scmGraph.historyItemHoverAdditionsForeground', 'scmGraph.historyItemHoverDeletionsForeground']) {
    chk(`Git graph: ${key} / hover`, g(key), g('editorHoverWidget.background'), aa);
  }
  // Command center and agent sessions
  area = 'workbench';
  if (strict) {
    chk('Command center: text', r('commandCenter.foreground'), g('titleBar.activeBackground'), text);
    chk('Command center: text (inactive window)', r('commandCenter.inactiveForeground'), g('titleBar.inactiveBackground'), aa);
  } else {
    // With the AI features, the default, the agents widget replaces the classic box: its text has an opacity of 0.6
    // (agentTitleBarStatusWidget.ts), and the Modern UI makes its background transparent (commandCenter.css). At 60%, a
    // light text can reach 7:1, on a title bar up to #181818, and no dark text can. No style sheet reads
    // commandCenter.inactiveForeground
    const title = behind(g('titleBar.activeBackground'));
    chk('Command center: text', dim(r('commandCenter.foreground'), title, 60), title, hc && light ? MINIMUMS.textDimmed : text);
  }
  area = 'chat';
  chk('Agent sessions: panel text', r('agentsPanel.foreground'), r('agentsPanel.background'), text);
  chk('Agent sessions: input', r('agentsChatInput.foreground'), r('agentsChatInput.background'), text);
  chk('Agent sessions: placeholder', r('agentsChatInput.placeholderForeground'), r('agentsChatInput.background'), aa);
  chk('Agent sessions: badges', r('agentsBadge.foreground'), r('agentsBadge.background'), aa);

  // Syntax: in strict mode, a category without a color fails, since it would take the color of the text
  area = 'syntax';
  const selected = hc ? MINIMUMS.textHighContrast : MINIMUMS.syntaxSelected;
  for (const label of Object.keys(TOKEN_PROBES)) {
    syntaxCheck(`Token: ${label}`, label, bg, text);
    if (sel.color !== undefined && token(label).color !== undefined) {
      if (hc) chk(`Token: ${label} selected`, g('editor.selectionForeground'), sel, selected);
      else syntaxCheck(`Token: ${label} selected`, label, sel, selected);
    }
  }

  // Semantic tokens, shown when the theme enables them (always checked in strict mode): the same minimums
  const semantic = semanticColors(theme);
  if (strict) {
    for (const key of SEMANTIC_ROLES) {
      if (semantic.has(key)) continue;
      rows.push({
        result: { label: `Semantic: ${key}`, value: null, minimum: text.value, status: 'missing' },
        details: { area, measure: 'presence', minimum: MINIMUMS.requiredSemantic, selector: key },
      });
    }
  }
  if (strict || theme.semanticHighlighting) {
    for (const [key, color] of [...semantic].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
      if (color.color === undefined) continue;
      chk(`Semantic: ${key}`, color, bg, text);
      if (sel.color !== undefined) chk(`Semantic: ${key} selected`, hc ? g('editor.selectionForeground') : color, sel, selected);
    }
  }

  if (hc) {
    // Defaults of VS Code in high contrast, meant for another text: a theme that does not set them shows, for
    // example, inline code in dark text on navy blue. In strict mode, these defaults count.
    const shownOr = (key: string, useDefault: boolean) => strict && !useDefault ? g(key) : r(key);
    const hcPairs: [string, boolean, string, Area][] = [['terminal.foreground', false, 'terminalStickyScrollHover.background', 'terminal']];
    if (light) {
      hcPairs.push(['textPreformat.foreground', false, 'textPreformat.background', 'workbench'],
        ['debugView.exceptionLabelForeground', true, 'debugView.exceptionLabelBackground', 'debug'],
        ['statusBarItem.warningForeground', true, 'statusBarItem.warningBackground', 'workbench']);
    }
    for (const [fgKey, fgDefault, bgKey, shownIn] of hcPairs) {
      area = shownIn;
      chk(`${fgKey} / ${bgKey}`, shownOr(fgKey, fgDefault), shownOr(bgKey, true), text);
    }
  }

  // WCAG 1.4.1: the styles are a rule of 365 Day & Night. For other themes they are information: the syntax shows
  // these tokens too (`//`, `#`...), and VS Code strikes through deprecated code and underlines errors itself
  rows.push(...styleChecks(theme, syntax, strict));
  return rows;
}

/** What chk() measures: a label, the color on top, the one under it and the minimum. */
type ContrastCheck = [label: string, top: TracedColor, under: TracedColor, minimum: Minimum & { value: number }];

/**
 * General mode: the parts that the Modern UI of VS Code (`workbench.experimental.modernUI`, on by default) shows with
 * other colors than the classic layout, with its default tab style. Each takes the place of the check of the classic
 * layout, or null when there is nothing left to measure. The style sheets are in contrib/modernUI/browser/media.
 */
function modernUI(r: (key: string) => TracedColor, bg: TracedColor, hc: boolean): ReadonlyMap<string, ContrastCheck | null> {
  const { text, textDimmed, nonText } = MINIMUMS;
  const on = (key: string, under = bg) => compose(r(key), under);
  const check = (top: string, under: string, back: TracedColor, minimum: ContrastCheck[3]): ContrastCheck => [`${top} / ${under}`, r(top), back, minimum];
  // The strip behind the inactive tabs of the editor and of the panel. The active one opens on the part that it shows
  const tabs = 'editorGroupHeader.connectedTabsBackground';
  const strip = on(tabs);
  const bar = on('modernActivityBar.background');
  // The background that the theme gives to the active icon, otherwise the one of the Modern UI. None in high contrast
  const item = r('activityBar.activeBackground').color === undefined ? 'modernActivityBarItem.activeBackground' : 'activityBar.activeBackground';
  const icon = 'modernActivityBarItem.activeForeground';
  return new Map<string, ContrastCheck | null>([
    ['tab.activeForeground / tab.activeBackground', check('modernEditorTab.activeForeground', 'editor.background', bg, text)],
    // tabs.css draws the inactive tabs with the text color at 50%. The default style gives them their own color back, but
    // not in high contrast: no color can then reach 7:1
    ['tab.inactiveForeground / tab.inactiveBackground', hc
      ? [`foreground (dimmed) / ${tabs}`, dim(r('foreground'), strip, 50), strip, textDimmed]
      : check('tab.inactiveForeground', tabs, strip, text)],
    // The active tab has the same colors in a group without the focus
    ['tab.unfocusedActiveForeground / tab.unfocusedActiveBackground', null],
    ['panelTitle.activeForeground / panel.background', check('modernTab.activeForeground', 'panel.background', on('panel.background'), text)],
    ['panelTitle.inactiveForeground / panel.background', check('panelTitle.inactiveForeground', tabs, strip, text)],
    // The icons of the Activity Bar: 3:1, also in high contrast. Its badge shows text
    ['activityBar.foreground / activityBar.background', [`${icon} / active item`, r(icon), hc ? bar : on(item, bar), nonText]],
    ['activityBar.inactiveForeground / activityBar.background', check('activityBar.inactiveForeground', 'modernActivityBar.background', bar, nonText)],
    ['sideBarSectionHeader.foreground / sideBarSectionHeader.background', check('sideBarSectionHeader.foreground', 'sideBar.background', on('sideBar.background'), text)],
  ]);
}

const GIT_STATES = ['modified', 'added', 'deleted', 'untracked', 'conflicting'];

/**
 * The checks that general mode measures with other keys than strict mode and 0.2.2, under their label there, with the
 * label that they have in general mode. Their colors are not the same: an exception for one does not apply to the other.
 */
export const RENAMED_CHECKS: ReadonlyMap<string, readonly string[]> = new Map([
  ...GIT_STATES.map((state) => `gitDecoration.${state}ResourceForeground / list.`).map((start): [string, string[]] => [`${start}activeSelectionBackground`, [`${start}inactiveSelectionBackground`]]),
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

/** A color as chk() and the terminal measure it: unchanged in '#RRGGBB', otherwise composed on what is under it. */
function opaque(color: TracedColor, on: TracedColor): TracedColor & { color: string } {
  const result = color.color?.length === 7 ? color : compose(color, on);
  if (result.color === undefined) throw new Error('a color to measure is missing');
  return { color: result.color, source: result.source };
}

/** WCAG 1.4.1: the styles of the TextMate scopes, and the semantic rule for deprecated code. */
function styleChecks(theme: Theme, syntax: Syntax, strict: boolean): Entry<Check, CheckDetails>[] {
  const row = (label: string, style: string, present: boolean, details: { scope?: string; rule?: TokenRule; selector?: string }): Entry<Check, CheckDetails> => ({
    result: { label: `Style (WCAG 1.4.1): ${label}`, value: null, minimum: style, status: present ? 'pass' : 'fail', ...(strict ? {} : { information: true }) },
    details: { area: 'syntax', measure: 'style', minimum: styleMinimum(style, strict), ...details },
  });
  const rows = REQUIRED_STYLES.map(([label, scope, style]) => {
    const { fontStyle, rule } = syntax.style(scope);
    const present = fontStyle !== FontStyle.NotSet && (fontStyle & FONT_STYLES[style]) !== 0;
    return row(label, style, present, { scope, ...(rule ? { rule } : {}) });
  });
  // TypeScript and other languages mark deprecated code with a semantic token: the rule `*.deprecated` covers them all
  if (strict || theme.semanticHighlighting) {
    let deprecated: unknown;
    for (const rule of theme.semanticTokenColors) if (rule.selector === '*.deprecated') deprecated = rule.style;
    const style = typeof deprecated === 'object' && deprecated !== null ? deprecated as Record<string, unknown> : undefined;
    const present = style !== undefined && (style.strikethrough === true
      || (typeof style.fontStyle === 'string' && style.fontStyle.split(/\s+/).includes('strikethrough')));
    rows.push(row('deprecated semantic token struck through', 'strikethrough', present, { selector: '*.deprecated' }));
  }
  return rows;
}

function combinations<T>(items: readonly T[]): [T, T][] {
  return items.flatMap((a, i) => items.slice(i + 1).map((b): [T, T] => [a, b]));
}

/**
 * Where VS Code 1.147.0 draws the colors to tell apart, so that a transparent one is measured on what is under it:
 * - the syntax colors, and the squiggles of errors, warnings and infos, on the editor (`.monaco-editor` in editor.css,
 *   the squiggles of codeEditorWidget.ts);
 * - the changes in the gutter of the editor (`.monaco-editor .margin` in margin.css, dirtydiffDecorator.css);
 * - the test results in three places: the Test Explorer in the side bar and the Test Results in the panel
 *   (testing.contribution.ts), and the gutter of the editor (testingDecorations.ts). A pair must stay distinct in each;
 * - the Git graph lines in the Source Control views, in the side bar unless the user moves them (scm.contribution.ts).
 */
const SYNTAX_BACKGROUNDS = ['editor.background'];
const GUTTER_BACKGROUNDS = ['editorGutter.background'];
const TEST_BACKGROUNDS = ['sideBar.background', 'panel.background', 'editorGutter.background'];
const DISTINCTION_PLACES: Readonly<Record<string, { area: Area; backgrounds: readonly string[] }>> = {
  ...Object.fromEntries(['error', 'warning', 'info'].map((name) => [name, { area: 'editor', backgrounds: SYNTAX_BACKGROUNDS }])),
  ...Object.fromEntries(['added', 'modified', 'deleted'].map((name) => [name, { area: 'editor', backgrounds: GUTTER_BACKGROUNDS }])),
  ...Object.fromEntries(['test passed', 'test failed'].map((name) => [name, { area: 'testing', backgrounds: TEST_BACKGROUNDS }])),
  ...Object.fromEntries(GRAPH_LINES.map((name) => [name, { area: 'git', backgrounds: ['sideBar.background'] }])),
};
const SYNTAX_PLACES = { area: 'syntax', backgrounds: SYNTAX_BACKGROUNDS } as const;

/** The area of a color to tell apart, also of one that was not measured. */
export function distinctionArea(name: string): Area {
  return (DISTINCTION_PLACES[name] ?? SYNTAX_PLACES).area;
}

/** Each color to tell apart, as each place where VS Code draws it shows it (see DISTINCTION_PLACES). */
type ShownColors = Map<string, { area: Area; backgrounds: readonly string[]; colors: TracedColor[] }>;

/**
 * A color as it shows on a background: unchanged when it is opaque, composed on the background when it is transparent,
 * as the contrast checks do (a transparent background is first composed on the editor background). Without color when
 * there is none, or no background to show a transparent one on.
 */
function shownOn(color: TracedColor, background: TracedColor, editor: TracedColor): TracedColor {
  if (color.color === undefined || parse(color.color).alpha >= 1) return color;
  return compose(color, background.color === undefined || parse(background.color).alpha >= 1 ? background : compose(background, editor));
}

/**
 * The colors to tell apart as they show: the syntax colors, then the alerts, test results and Git graph lines. In
 * general mode, the syntax colors are those of the contexts, by their index in SYNTAX_CONTEXTS.
 */
function distinctColors(colors: Colors, tokens: Map<string, TracedColor>, contexts: readonly ContextColor[]): { syntax: ShownColors; alerts: ShownColors } {
  const editor = colors.shown('editor.background');
  const shown = (color: TracedColor, places: { area: Area; backgrounds: readonly string[] }) => (
    { ...places, colors: places.backgrounds.map((key) => shownOn(color, colors.shown(key), editor)) }
  );
  const syntax: ShownColors = contexts.length > 0
    ? new Map(contexts.map(({ color }, i) => [String(i), shown(color, SYNTAX_PLACES)]))
    : new Map(DISTINCT_TOKENS.flatMap((name) => {
      const color = tokens.get(name);
      return color?.color === undefined ? [] : [[name, shown(color, SYNTAX_PLACES)] as const];
    }));
  const alerts = new Map(Object.entries(ALERT_KEYS).map(([name, key]) => [name, colors.get(key)]));
  alerts.set('test passed', colors.get('testing.iconPassed'));
  alerts.set('test failed', colors.get('testing.iconFailed'));
  GRAPH_LINES.forEach((name, i) => alerts.set(name, colors.get(`scmGraph.foreground${String(i + 1)}`)));
  return { syntax, alerts: new Map([...alerts].map(([name, color]) => [name, shown(color, DISTINCTION_PLACES[name] ?? SYNTAX_PLACES)])) };
}

type Closest = Omit<Distinction, 'view' | 'status'>;

/**
 * For each pair, the model that brings its two colors the closest (the first one on a tie), in the place where they
 * are the closest, from closest to farthest. The colors given are those measured: opaque, as that place shows them.
 */
function closest(colors: ShownColors, pairs: readonly [string, string][], models: Readonly<Record<string, Simulation | null>>): Entry<Closest, DistinctionDetails>[] {
  const found: Entry<Closest, DistinctionDetails>[] = [];
  for (const [a, b] of pairs) {
    const shownA = colors.get(a);
    const shownB = colors.get(b);
    if (!shownA || !shownB) continue;
    let best: { model: string; simulation: Simulation | null; delta: number; ca: string; cb: string; traced: [TracedColor, TracedColor] } | undefined;
    for (const [i, tracedA] of shownA.colors.entries()) {
      const tracedB = shownB.colors[i];
      if (tracedA.color === undefined || tracedB?.color === undefined) continue;
      for (const [model, simulation] of Object.entries(models)) {
        const delta = deltaE2000(tracedA.color, tracedB.color, simulation);
        if (best === undefined || delta < best.delta) best = { model, simulation, delta, ca: tracedA.color, cb: tracedB.color, traced: [tracedA, tracedB] };
      }
    }
    if (!best) continue;
    found.push({
      result: { pair: [a, b], deltaE2000: best.delta, model: best.model || null, cie76: deltaE(best.ca, best.cb, best.simulation), colors: [best.ca.toUpperCase(), best.cb.toUpperCase()] },
      details: { area: shownA.area, metric: 'CIEDE2000', minimum: differenceMinimum(MIN_DELTA_E_2000), colors: best.traced, places: shownA.backgrounds },
    });
  }
  return found.sort((x, y) => x.result.deltaE2000 - y.result.deltaE2000);
}

/** The closest syntax pairs for some simulation models. */
type SyntaxPairs = (models: Readonly<Record<string, Simulation | null>>) => Entry<Closest, DistinctionDetails>[];

/** The pairs of contexts of two categories in the same language, by their index in SYNTAX_CONTEXTS, for some roles. */
function samePlace(contexts: readonly ContextColor[], [a, b]: readonly [string, string], role: (context: SyntaxContext) => boolean): [string, string][] {
  const of = (category: string) => contexts.flatMap(({ context }, i) => (context.category === category && role(context) ? [i] : []));
  return of(a).flatMap((i) => of(b).flatMap((j): [string, string][] => {
    const [x, y] = [contexts[i]?.context, contexts[j]?.context];
    return x && y && x.language === y.language && !sameCode(x, y) ? [[String(i), String(j)]] : [];
  }));
}

const isMain = (context: SyntaxContext) => context.role === MAIN_ROLES[context.category];

/** A context by its key in the syntax colors, its index in SYNTAX_CONTEXTS. */
function contextAt(contexts: readonly ContextColor[], key: string): SyntaxContext {
  const found = contexts[Number(key)];
  if (!found) throw new Error(`no syntax context ${key}`);
  return found.context;
}

/**
 * General mode: two syntax categories are compared in each language, on their main roles, and the smallest difference
 * counts, the first one on a tie (decision 4). Two contexts with the same scopes and semantic token are not compared.
 */
function contextPairs(shown: ShownColors, contexts: readonly ContextColor[], models: Readonly<Record<string, Simulation | null>>): Entry<Closest, DistinctionDetails>[] {
  const found: Entry<Closest, DistinctionDetails>[] = [];
  const of = (key: string) => contextAt(contexts, key);
  for (const pair of combinations(DISTINCT_TOKENS)) {
    const measured = closest(shown, samePlace(contexts, pair, isMain), models);
    const [best] = measured;
    if (!best) continue;
    found.push({
      result: { ...best.result, pair: [...pair], contexts: [contextName(of(best.result.pair[0])), contextName(of(best.result.pair[1]))] },
      details: { ...best.details, contexts: measured.map(({ result }) => ({ contexts: [of(result.pair[0]), of(result.pair[1])], value: result.deltaE2000, colors: result.colors })) },
    });
  }
  return found.sort((x, y) => x.result.deltaE2000 - y.result.deltaE2000);
}

/**
 * General mode, for information: two categories in the same language, when one of them is not in its main role, with
 * colors that no pair of main roles already compares. The smallest difference over every vision and simulation.
 */
function otherRoles(shown: ShownColors, contexts: readonly ContextColor[]): OtherRole[] {
  const models = Object.fromEntries(Object.entries(VIEWS).flatMap(([view, simulations]) => Object.entries(simulations).map(([model, simulation]) => [`${view} ${model}`, simulation])));
  const colorsOf = (pair: [string, string]) => pair.map((key) => shown.get(key)?.colors[0]?.color).join(' ');
  const found: OtherRole[] = [];
  for (const pair of combinations(DISTINCT_TOKENS)) {
    const compared = new Set(samePlace(contexts, pair, isMain).map(colorsOf));
    const others = samePlace(contexts, pair, () => true).filter((keys) => !keys.every((key) => isMain(contextAt(contexts, key))) && !compared.has(colorsOf(keys)));
    for (const { result } of closest(shown, others, models)) {
      found.push({ pair: [...pair], contexts: [contextAt(contexts, result.pair[0]), contextAt(contexts, result.pair[1])], value: result.deltaE2000, colors: result.colors });
    }
  }
  return found;
}

/** The pairs to tell apart in each vision: syntax categories, then alerts, test results and Git graph lines. */
function distinctions(syntaxPairs: SyntaxPairs, alerts: ShownColors): Entry<Distinction, DistinctionDetails>[] {
  const found: Entry<Distinction, DistinctionDetails>[] = [];
  for (const [view, models] of Object.entries(VIEWS) as [View, Readonly<Record<string, Simulation | null>>][]) {
    for (const { result, details } of [...syntaxPairs(models), ...closest(alerts, ALERT_PAIRS, models)]) {
      found.push({ result: { view, ...result, status: result.deltaE2000 >= MIN_DELTA_E_2000 ? 'pass' : 'fail' }, details });
    }
  }
  return found;
}

/**
 * Whether a check counts as a failure: a failed measure, or a missing color in strict mode; never information, and
 * never a check that the configuration ignores.
 */
export function isFailure(check: Check | Distinction, strict = false): boolean {
  if ('information' in check || check.ignored !== undefined) return false;
  return check.status === 'fail' || (strict && check.status === 'missing');
}

// ----- Variety between the themes of an extension (rule of 365 Day & Night, strict mode)

/** The surfaces compared between the themes of a type, with their CIE76 threshold (normal, high contrast). */
const SURFACES: readonly [string, number | null, number | null][] = [
  ['editor.background', 8, 4],
  ['sideBar.background', 7, 4],
  ['statusBar.background', null, null],
  ['activityBarBadge.background', 25, 25],
];
const SYNTAX_ROLES = ['keyword', 'function', 'string', 'number', 'class', 'comment'] as const;
const MIN_SYNTAX = 18;
const MAX_PER_FAMILY = 3;
const FAMILIES = ['pink', 'red-orange', 'yellow', 'green', 'blue-green', 'cyan', 'blue', 'violet'] as const;
const NEUTRAL_CHROMA = 4;

/** One of 8 sectors of 45° of the CIELAB hue, or `neutral` under a chroma of 4, where the hue does not show. */
export function hueFamily(color: string): string {
  const [, a, b] = lab(color);
  if (Math.hypot(a, b) < NEUTRAL_CHROMA) return 'neutral';
  const hue = (((Math.atan2(b, a) * 180) / Math.PI) % 360 + 360) % 360;
  return FAMILIES[Math.floor(((hue + 22.5) % 360) / 45)] ?? 'neutral';
}

export interface PairDistance {
  themes: [string, string];
  deltaE: number;
}

export interface VarietyMeasure {
  /** A workbench color, or `syntax` for the mean of 6 syntax colors. */
  measure: string;
  /** CIE76 threshold; null for a measure given for information. */
  threshold: number | null;
  /** Every pair of themes, from the closest to the farthest. */
  pairs: PairDistance[];
  /** The mean CIEDE2000 difference, for information: the thresholds stay in CIE76. */
  meanDeltaE2000: number;
  /** The same pairs with each color blindness simulation (Machado 2009), for information. */
  colorBlindness: Record<Deficiency, PairDistance[]> | null;
}

export interface Variety {
  uiTheme: UiTheme;
  themes: string[];
  measures: VarietyMeasure[];
  /** Hue family of each theme, for the editor background and the accent; at most 3 themes per family. */
  families: Record<'editor.background' | 'activityBarBadge.background', Record<string, string>>;
  maxPerFamily: number;
  /** Themes that lack a color or a syntax role that a measure needs: the measure is then left out. */
  missing: string[];
}

export interface NamedTheme {
  /** A name for the reports, such as the path of the theme in its extension. */
  name: string;
  uiTheme: UiTheme;
  theme: Theme;
}

/**
 * Rule of 365 Day & Night: the themes of one type in an extension must look different from each other. Each pair of
 * themes is compared on the editor background, the side bar, the accent and the syntax colors (CIE76, which the
 * thresholds of the project use), and at most 3 themes may share a hue family.
 */
export function auditVariety(themes: readonly NamedTheme[]): Variety[] {
  const result: Variety[] = [];
  for (const uiTheme of ['vs', 'vs-dark', 'hc-black', 'hc-light'] as const) {
    const group = themes.filter((t) => t.uiTheme === uiTheme);
    if (group.length === 0) continue;
    const hc = uiTheme.startsWith('hc');
    const names = group.map((t) => t.name);
    const missing = new Set<string>();
    const measures: VarietyMeasure[] = [];
    const measure = (name: string, threshold: number | null, values: (string | undefined)[] | (Map<string, string> | undefined)[],
      distance: (a: never, b: never, simulation: Simulation | null, metric: typeof deltaE) => number) => {
      if (values.some((v) => v === undefined)) {
        values.forEach((v, i) => { if (v === undefined) missing.add(names[i] ?? ''); });
        return;
      }
      const pairsFor = (simulation: Simulation | null, metric: typeof deltaE) => combinations(values.map((_, i) => i))
        .map(([i, j]) => ({ i, j, d: distance(values[i] as never, values[j] as never, simulation, metric) }))
        .sort((x, y) => x.d - y.d || x.i - y.i || x.j - y.j)
        .map(({ i, j, d }): PairDistance => ({ themes: [names[i] ?? '', names[j] ?? ''], deltaE: d }));
      const pairs = pairsFor(null, deltaE);
      const mean2000 = pairsFor(null, deltaE2000).reduce((sum, p) => sum + p.deltaE, 0) / Math.max(pairs.length, 1);
      measures.push({
        measure: name, threshold, pairs, meanDeltaE2000: mean2000,
        colorBlindness: threshold === null ? null : {
          protan: pairsFor(MACHADO.protan, deltaE), deutan: pairsFor(MACHADO.deutan, deltaE), tritan: pairsFor(MACHADO.tritan, deltaE),
        },
      });
    };
    const surface = (a: string, b: string, simulation: Simulation | null, metric: typeof deltaE) => metric(a, b, simulation);
    for (const [key, normal, high] of SURFACES) measure(key, hc ? high : normal, group.map((t) => t.theme.colors[key]), surface);
    const syntax = group.map((t) => {
      const tokens = tokenColors(t.theme, t.uiTheme, true);
      return SYNTAX_ROLES.every((role) => tokens.has(role)) ? tokens : undefined;
    });
    const syntaxDelta = (a: Map<string, string>, b: Map<string, string>, simulation: Simulation | null, metric: typeof deltaE) =>
      SYNTAX_ROLES.reduce((sum, role) => sum + metric(a.get(role) ?? '', b.get(role) ?? '', simulation), 0) / SYNTAX_ROLES.length;
    measure('syntax', MIN_SYNTAX, syntax, syntaxDelta);
    const families = (key: 'editor.background' | 'activityBarBadge.background') => Object.fromEntries(group.flatMap((t) => {
      const color = t.theme.colors[key];
      return color === undefined ? [] : [[t.name, hueFamily(color)]];
    }));
    result.push({
      uiTheme, themes: names, measures, maxPerFamily: MAX_PER_FAMILY, missing: [...missing],
      families: { 'editor.background': families('editor.background'), 'activityBarBadge.background': families('activityBarBadge.background') },
    });
  }
  return result;
}

/** The failures of a variety: pairs under a threshold, and hue families with more than 3 themes. */
export function varietyFailures(variety: Variety): string[] {
  const failures: string[] = [];
  for (const { measure, threshold, pairs } of variety.measures) {
    if (threshold === null) continue;
    for (const { themes, deltaE: d } of pairs) {
      if (d < threshold) failures.push(`${measure}: ${themes.join(' / ')} ${formatMeasure(d, threshold, 1)} < ${String(threshold)}`);
    }
  }
  for (const [key, families] of Object.entries(variety.families)) {
    const counts = new Map<string, string[]>();
    for (const [name, family] of Object.entries(families)) counts.set(family, [...(counts.get(family) ?? []), name]);
    for (const [family, names] of counts) if (names.length > variety.maxPerFamily) failures.push(`${key}: ${String(names.length)} themes in the ${family} family`);
  }
  for (const name of variety.missing) failures.push(`${name}: a color or a syntax role that the variety needs is missing`);
  return failures;
}
