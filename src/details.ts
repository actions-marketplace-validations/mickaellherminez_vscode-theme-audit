// What the audit knows about its results and the reports do not write: what each check measures, where its minimum
// comes from, and where its colors come from. The engine fills it while it measures, with the colors that it measures:
// nothing is computed twice, or rebuilt from the labels. Internal: src/index.ts does not export it, and neither the
// Report nor the JSON report has it. Each list of details has the order of its list of results: the details of
// `checks[i]` are at `i`, also after applyConfig(), which keeps the order.

import { over, parse } from './color.ts';
import type { SyntaxContext } from './contexts.ts';

// ----- Colors

/** A color at one point of its way to the measure, undefined when there is none, and where it comes from. */
export interface TracedColor {
  color: string | undefined;
  source: ColorSource;
}

/** A value as a theme file writes it, when VS Code reads another color: `blue` is shown as #FF0000. */
interface Written {
  /** The file that sets it: an index in the files of the theme, 0 for the theme itself, then those it includes. */
  file?: number;
  written?: string;
}

/**
 * A key of the workbench colors. `theme`: the theme sets it, or a file that it includes. `default`: a color that VS
 * Code gives. `derived`: a default of VS Code that reads other keys, those of `reads`. `none`: nothing gives a color. `unset`: in
 * strict mode, the theme does not set it, and a default of VS Code does not count.
 */
export interface KeySource extends Written {
  kind: 'key';
  key: string;
  origin: 'theme' | 'default' | 'derived' | 'none' | 'unset';
  /** The default is the one that the extension contributes, not the one of VS Code. */
  contributed?: true;
  /**
   * For a derived color, the keys that its default reads, in order. Partial, and not a chain of causes: a default may
   * keep only one of them, and a key whose mere presence decides between two defaults is not listed.
   */
  reads?: TracedColor[];
}

/** A rule of `tokenColors`, as vscode-textmate matches it. */
export interface TokenRule {
  /** Its place in the `tokenColors` of the theme, those of the included files first. */
  index: number;
  /** The selector that matches, among those of the rule. */
  selector: string;
  name?: string;
  /** Its file, as for a color. */
  file?: number;
}

export type ColorSource =
  | KeySource
  /** The color of a TextMate scope, or of a stack of them, outermost first, with spaces between. Without `rule`, no rule of the theme colors it. */
  | { kind: 'token'; scope: string; rule?: TokenRule }
  /** The last rule of `semanticTokenColors` with this selector. */
  | ({ kind: 'semantic'; selector: string } & Written)
  /** `missing` has no color: VS Code itself shows `used` there, or the audit reads it instead. */
  | { kind: 'fallback'; missing: TracedColor; used: TracedColor; by: 'vscode' | 'audit' }
  /** A transparent color, composed on the one under it. Any color, without result, when there is none under it. */
  | { kind: 'composed'; color: TracedColor; on: TracedColor }
  /** A text of the terminal that xterm.js darkens or lightens to reach its minimum contrast. */
  | { kind: 'terminal'; color: TracedColor; on: TracedColor; minimum: number }
  /** A text that VS Code itself draws partly transparent, whatever the theme, with this opacity. */
  | { kind: 'dimmed'; color: TracedColor; on: TracedColor; percent: number };

/** The first color, or the second one when it has none. */
export function either(first: TracedColor, second: TracedColor, by: 'vscode' | 'audit' = 'audit'): TracedColor {
  return first.color === undefined ? { color: second.color, source: { kind: 'fallback', missing: first, used: second, by } } : first;
}

/** A color on another one, as over() composes it; an opaque color keeps its source. Undefined when one is missing. */
export function compose(color: TracedColor, on: TracedColor): TracedColor {
  if (color.color === undefined) return color;
  if (on.color === undefined) return { color: undefined, source: { kind: 'composed', color, on } };
  const opaque = parse(color.color).alpha >= 1;
  return { color: over(color.color, on.color), source: opaque ? color.source : { kind: 'composed', color, on } };
}

/**
 * A text with the opacity that VS Code gives it, in percent, over an opaque color, as the screen shows it: the exact mix,
 * also with its own transparency, rounded once for each channel, the halves up. Whole numbers: a half is seen as such.
 */
export function dim(color: TracedColor, on: TracedColor, percent: number): TracedColor {
  const source: ColorSource = { kind: 'dimmed', color, on, percent };
  if (color.color === undefined || on.color === undefined) return { color: undefined, source };
  const { rgb, alpha } = parse(color.color);
  const under = parse(on.color).rgb;
  const whole = 255 * 100;
  const part = Math.round(alpha * 255) * percent;
  const channels = rgb.map((v, i) => Math.floor((Math.round(v * 255) * part + Math.round((under[i] ?? 0) * 255) * (whole - part)) / whole + 0.5));
  return { color: `#${channels.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase(), source };
}

// ----- Minimums

/** The criteria of WCAG 2.2 that the audit refers to, with the value that they give, if any. */
export const CRITERIA = {
  '1.4.1': { name: 'Use of Color', level: 'A', value: null },
  '1.4.3': { name: 'Contrast (Minimum)', level: 'AA', value: 4.5 },
  '1.4.6': { name: 'Contrast (Enhanced)', level: 'AAA', value: 7 },
  '1.4.11': { name: 'Non-text Contrast', level: 'AA', value: 3 },
} as const;

/**
 * Where a minimum comes from. The minimum that a result was compared with, after the configuration, is in the result;
 * a configuration changed it when it is not `value`.
 */
export interface Minimum {
  /** The minimum of the audit, before the configuration; a style for a style; null for a color that must be there. */
  value: number | string | null;
  /** The criterion of WCAG that gives the value, or that the observation refers to. */
  criterion?: keyof typeof CRITERIA;
  /**
   * Who applies it there. `wcag`: the criterion, for what the check measures. `project`: a rule or a choice of this
   * audit, even when its value is one of WCAG. `strict`: a rule of strict mode. `information`: never a failure.
   */
  policy: 'wcag' | 'project' | 'strict' | 'information';
  /** Why the audit uses it there. */
  reason: string;
  /** No written reason was found for this value (docs/checks.md): the report must not give it another one. */
  undocumented?: true;
}

const UNDOCUMENTED = { policy: 'project', undocumented: true } as const;

/** Every minimum of the checks. Two with the same value are two rules: 3 is WCAG 1.4.11 for an icon, not for a text. */
export const MINIMUMS = {
  text: { value: 4.5, criterion: '1.4.3', policy: 'wcag', reason: 'text' },
  textHighContrast: { value: 7, criterion: '1.4.6', policy: 'project', reason: 'the audit asks for enhanced contrast for the text of high contrast themes' },
  textDimmed: { value: 7, criterion: '1.4.6', policy: 'information', reason: 'VS Code draws this text partly transparent in high contrast themes: at 50%, no text reaches this value, and at 60%, no dark text does' },
  textStrict: { value: 7, criterion: '1.4.6', policy: 'strict', reason: 'strict mode asks for enhanced contrast for the main text' },
  consoleSelectedText: { value: 4.5, criterion: '1.4.3', policy: 'project', reason: 'the debug console keeps its colors on the selection: asking for 7 on both backgrounds would make some of them almost black' },
  nonText: { value: 3, criterion: '1.4.11', policy: 'wcag', reason: 'indicator, border, icon or line' },
  selectionVisible: { value: 1.35, ...UNDOCUMENTED, reason: 'a selection must show on its background' },
  selectionVisibleHighContrast: { value: 3, ...UNDOCUMENTED, reason: 'a selection must show on its background, more in a high contrast theme' },
  consoleSelectionVisibleHighContrast: { value: 2, ...UNDOCUMENTED, reason: 'the selection of the debug console must show on its background, more in a high contrast theme' },
  inactiveSelectionVisible: { value: 1.25, ...UNDOCUMENTED, reason: 'an inactive selection must show on its background' },
  selectionOnLine: { value: 1.2, ...UNDOCUMENTED, reason: 'a selection must show on the current line' },
  occurrences: { value: 2, ...UNDOCUMENTED, reason: 'the border of the other occurrences must show' },
  occurrencesHighContrast: { value: 3, ...UNDOCUMENTED, reason: 'the border of the other occurrences must show, more in a high contrast theme' },
  ansiBlack: { value: 3, ...UNDOCUMENTED, reason: 'the black colors of the terminal, lower than for another text' },
  syntaxSelected: { value: 3, ...UNDOCUMENTED, reason: 'a syntax color on the selection, lower than for another text' },
  gitIgnored: { value: 3, ...UNDOCUMENTED, reason: 'the name of a file that Git ignores, lower than for another text' },
  gitSelected: { value: 3, ...UNDOCUMENTED, reason: 'a selected file keeps the color of its Git state, which must stay visible on the selection' },
  buttonDifference: { value: 15, policy: 'strict', undocumented: true, reason: 'the status bar button of 365 Day & Night must differ from the text of the status bar' },
  editorBackground: { value: null, policy: 'project', reason: 'every check needs the background of the editor' },
  requiredKey: { value: null, policy: 'strict', reason: 'a recent surface whose default in VS Code ignores the theme' },
  requiredSemantic: { value: null, policy: 'strict', reason: 'a semantic rule that every theme must set' },
} as const satisfies Record<string, Minimum>;

/** The styles of WCAG 1.4.1: a rule in strict mode, an observation otherwise. The criterion asks for no given style. */
export function styleMinimum(style: string, strict: boolean): Minimum {
  return {
    value: style, criterion: '1.4.1', policy: strict ? 'strict' : 'information',
    reason: strict ? 'strict mode asks for a style where the color carries a meaning' : 'a style would carry the meaning without the color; VS Code or the syntax may already show it',
  };
}

/** The CIEDE2000 difference between two colors to tell apart, for this value; information for achromatopsia. */
export function differenceMinimum(value: number, information = false): Minimum {
  return { value, policy: information ? 'information' : 'project', reason: 'an empirical rule, calibrated on the themes of 365 Day & Night, not the result of a perception study' };
}

// ----- Results

/** Where VS Code shows what a check measures. */
export type Area = 'editor' | 'syntax' | 'terminal' | 'debug' | 'workbench' | 'git' | 'testing' | 'chat' | 'notebook';

interface Measured {
  area: Area;
  minimum: Minimum;
}

/** The two colors measured: the one on top and the one under it, or the two to tell apart. Opaque when measured. */
interface Colors {
  colors: [TracedColor, TracedColor];
}

export type CheckDetails = Measured & (
  /**
   * A contrast ratio of WCAG 2. In general mode, a category of the syntax contexts has `contexts`: each of its contexts
   * with its ratio, in the order of src/contexts.ts. The check has the lowest one, the first one on a tie.
   */
  | ({ measure: 'contrast'; contexts?: ContextValue[] } & Colors)
  /** A CIE76 difference: not a ratio. */
  | ({ measure: 'difference'; metric: 'CIE76' } & Colors)
  /** A font style, given by a TextMate scope or by a semantic rule; `rule` sets the font style of the scope. */
  | { measure: 'style'; scope?: string; rule?: TokenRule; selector?: string }
  /** A key or a semantic rule that must be there. */
  | { measure: 'presence'; key?: string; selector?: string }
);

export interface DistinctionDetails extends Measured, Colors {
  metric: 'CIEDE2000';
  /**
   * The keys of the backgrounds where VS Code draws this pair. Two opaque colors are the same on each; for a
   * transparent one, `colors` gives the background where the pair is the closest, the one measured.
   */
  places: readonly string[];
  /** In general mode, for two syntax categories: each pair of contexts compared, with its smallest difference. */
  contexts?: ContextPairValue[];
}

/** A syntax context that a check measures, with its ratio. */
export interface ContextValue {
  context: SyntaxContext;
  value: number;
}

/** Two syntax contexts in the same language, with their smallest difference, and the colors measured. */
export interface ContextPairValue {
  contexts: [SyntaxContext, SyntaxContext];
  value: number;
  colors: [string, string];
}

/** For information: two syntax categories in other roles than their main ones, with colors that no pair compares. */
export interface OtherRole extends ContextPairValue {
  pair: [string, string];
}

/** The details of a ThemeAudit, each list in the order of its results. */
export interface AuditDetails {
  checks: CheckDetails[];
  distinctions: DistinctionDetails[];
  achromatopsia: DistinctionDetails[];
  /** In general mode: the other roles of the syntax categories, in each vision and simulation. */
  otherRoles?: OtherRole[];
}

/** What identifies an extension in its package.json, as written there. */
export interface ExtensionIdentity {
  publisher?: string;
  name?: string;
  version?: string;
}

/** What the command was given. */
export interface InputDetails {
  kind: 'theme file' | 'extension folder' | 'vsix' | 'open-vsx';
  /** As the report names it: `open-vsx:publisher.name@1.2.3` with the version found. */
  name: string;
  /** The SHA-256 of the .vsix file itself. A theme file or a folder has none: it would not cover what they read. */
  sha256?: string;
}

export interface ThemeDetails {
  /** Index of its input in `inputs`. */
  input: number;
  /** The extension that declares the theme, if any. */
  extension?: ExtensionIdentity;
  /** The theme file, then those it includes, as the report names them. Empty when the theme cannot be read. */
  files: string[];
  /** Absent when the theme cannot be read. */
  audit?: AuditDetails;
  /** In general mode, the measured languages into which its extension injects grammars (`injectTo`), such as `source.ts`. */
  injected?: string[];
  /** Why it cannot be read, as in the report, without the folders of this computer: those of a .vsix are temporary. */
  error?: string;
}

/** The details of a Report: `themes[i]` is about `report.themes[i]`. */
export interface ReportDetails {
  inputs: InputDetails[];
  themes: ThemeDetails[];
  /** The configuration given with `--config`, as the report names it. */
  config?: string;
}

/** Where loadTheme() read what a theme sets: kept apart from the Theme, whose type is public. */
export interface ThemeSources {
  /** For each key of the workbench colors, the file that sets it, and its value when VS Code shows another color. */
  colors: Map<string, Written>;
  /** For each rule of `tokenColors`, the index of its file. */
  tokenColors: number[];
}
