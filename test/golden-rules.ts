// What the reports of general mode may change since the reference of the golden tests (REFERENCE in test/golden.ts).
//
// A pull request that corrects a measure adds one rule for each check that it changes. The rule gives the check as the
// reference names it and what it becomes; test/golden-control.ts measures it again from the theme files, and the sources
// must write that result, at the same place. The warnings about the exceptions of a configuration that do nothing follow
// the results, as in the reference; renamedCheck() declares the only one that changes. Everything else stays as the
// reference wrote it: the order of the checks, the pairs, achromatopsia, the other warnings, the errors, and the wording
// of the text and Markdown reports, but for the texts of TEXT_CHANGES, each declared by itself. A difference without a rule
// fails, a rule that the sources do not apply fails, and so does a rule that changes no result of the scenarios: it needs a
// scenario that it changes. In full, the first rule below is:
//
//   {
//     task: 'Part 2, Git colors of a selected file (#68)',
//     why: 'a focused list gives a selected file the color of the selection, not its Git color (iconlabel.css)…',
//     before: 'gitDecoration.modifiedResourceForeground / list.activeSelectionBackground',
//     after: {
//       label: 'gitDecoration.modifiedResourceForeground / list.inactiveSelectionBackground',
//       color: 'gitDecoration.modifiedResourceForeground',
//       on: ['list.inactiveSelectionBackground', 'sideBar.background', 'editor.background'],
//       minimum: 3,
//       information: false,
//     },
//   }
//
// The syntax contexts of part 5 also change what is not one check: SYNTAX_CHANGES declares each of these changes.
//
// When npm serves the next release, it becomes the reference, and these lists are emptied.

import type { Check } from '../src/audit.ts';
import type { SyntaxContext } from '../src/contexts.ts';
import type { UiTheme } from '../src/theme.ts';

/** A color key, or several in the order in which VS Code reads them: the first one that has a color gives it. */
export type Key = string | readonly string[];

/**
 * The colors of a syntax category in the contexts of src/contexts.ts, as VS Code shows them: the check measures each one
 * and has the lowest ratio, the first context on a tie, and the result names that context (`context`).
 */
export interface SyntaxColors {
  syntax: SyntaxContext['category'];
}

/** A contrast check, described by what VS Code shows. */
export interface Measure {
  /** The label of the check: the one that it had, or a new one. */
  label: string;
  /** The color on top: a text, an icon, a border or a selection, or the colors of a syntax category. */
  color: Key | SyntaxColors;
  /** The colors under it, the closest first. The last one is opaque, such as `editor.background`. */
  on: readonly Key[];
  /**
   * For a text that the terminal corrects: the contrast that the terminal gives it at least, 4.5 by default in every
   * theme type (`terminal.integrated.minimumContrastRatio`). The color measured is then the one that xterm.js makes of
   * the color above. It is not the minimum of the check, which is 7 in high contrast. Without it, no correction.
   */
  terminalContrast?: number;
  /**
   * For a text that VS Code itself draws partly transparent, whatever the theme: its opacity, in percent, such as 60 for
   * `opacity: 0.6` in a style sheet. The color measured is then the one that shows: the exact mix, rounded once for each
   * channel, the halves up, as on the screen. A color that is transparent in the theme keeps its own transparency too.
   */
  opacity?: number;
  /** The minimum, the same in every theme type or one for each, before the thresholds of a configuration. */
  minimum: number | Readonly<Record<UiTheme, number>>;
  /** Whether the result is given for information, and never a failure. */
  information: boolean;
}

/** A change of one check in the reports of general mode, made on purpose. */
export interface Rule {
  /** The task of the issue that makes it. */
  task: string;
  /** Why the result of the reference is not what VS Code shows. */
  why: string;
  /** The theme types where the check changes this way; every type by default. */
  types?: readonly UiTheme[];
  /** The label of the check in the reports of the reference. */
  before: string;
  /** What the check becomes, or null when it is removed. */
  after: Measure | null;
}

/**
 * A change of general mode that is not about one check. `pairs`: the pairs of syntax categories, in each vision, are those
 * of their contexts in the same language, on their main role, the closest pair counting (`contexts` gives it), and the
 * pairs of the other colors stay where they are. `achromatopsia`: the same, without color. `syntax`: each theme gives
 * the color of each context once, and the rule that gives it.
 */
export interface SyntaxChange {
  task: string;
  why: string;
  changes: 'pairs' | 'achromatopsia' | 'syntax';
}

/**
 * What the warning about an exception says when it names nothing but the label that a check had in the reference: the
 * labels of the rules that replace it. The exception does not apply to the new check, whose colors are not the same.
 */
export const renamedCheck = (labels: readonly string[]): string => (
  `matches nothing: ${labels.map((label) => `"${label}"`).join(' or ')} replaces it in general mode, with other colors: fix its name or remove it`
);

/**
 * A text of the text and Markdown reports that changes on purpose, because a rule gives a kind of result that the
 * reference never gives: its functions write it as another kind. It is in the line of a theme that counts its checks, and
 * in no other place.
 */
export interface TextChange {
  /** The task of the issue that makes it. */
  task: string;
  /** Why the text of the reference does not fit these results. */
  why: string;
  /** Whether it is about a result: of a kind that the reference never gives. */
  about: (check: Check) => boolean;
  /**
   * A result of a kind that the reference gives, and that its functions write as they write those: the golden tests run
   * without npm, so the functions of the sources write it instead. `--compare` checks this with those of the reference.
   */
  like: Omit<Check, 'label'>;
  /** For the checks of a theme that has such a result: what the functions of the reference write, and what the sources write. */
  text: (checks: readonly Check[]) => { before: string; after: string };
}

const isDimmed = (check: Check) => check.information === true && typeof check.minimum === 'number' && check.status !== 'pass';
const missingStyles = (n: number) => `${String(n)} style${n === 1 ? '' : 's'} of WCAG 1.4.1 missing (information)`;

export const TEXT_CHANGES: readonly TextChange[] = [
  {
    task: 'Part 3, contrasts given for information (#68)',
    why: 'the reference only gives styles for information, and counts these texts with them',
    about: isDimmed,
    like: { value: null, minimum: 'italic', status: 'fail', information: true },
    text: (checks) => {
      const dimmed = checks.filter(isDimmed).length;
      const styles = checks.filter((check) => check.information === true && check.status !== 'pass').length - dimmed;
      return {
        before: missingStyles(styles + dimmed),
        after: `${styles > 0 ? `${missingStyles(styles)}, ` : ''}${String(dimmed)} text${dimmed === 1 ? '' : 's'} that VS Code dims below the minimum (information)`,
      };
    },
  },
];

const SYNTAX_TASK = 'Part 5, syntax contexts (#68)';
const SYNTAX_WHY = 'one scope for each category is not what VS Code gives to common code: the colors are those of the contexts that VS Code 1.147.0 gives to TypeScript, JavaScript, Python, Rust and Go (src/contexts.ts), with the semantic colors when the theme enables them';

export const SYNTAX_CHANGES: readonly SyntaxChange[] = [
  { task: SYNTAX_TASK, why: `${SYNTAX_WHY}. Two categories are compared within one language, on their main role (decision 4)`, changes: 'pairs' },
  { task: SYNTAX_TASK, why: `${SYNTAX_WHY}. Achromatopsia compares the same contexts as the other visions`, changes: 'achromatopsia' },
  { task: SYNTAX_TASK, why: 'the JSON report gives the color of each context, so that a program can see which rule a language uses (decision 7)', changes: 'syntax' },
];

const EDITOR = 'editor.background';
/** The backgrounds of the window, the closest first: a transparent one is on the background of the editor. */
const SIDE_BAR = ['sideBar.background', EDITOR];
const PANEL = ['panel.background', EDITOR];
const GUTTER = ['editorGutter.background', EDITOR];
/** The terminal has the background of the panel when it has none of its own. */
const TERMINAL = [['terminal.background', 'panel.background'], EDITOR];
const TITLE_BAR = ['titleBar.activeBackground', EDITOR];
const ACTIVITY_BAR = ['modernActivityBar.background', EDITOR];
/** The strip behind the inactive tabs of the editor and of the panel: without a color, it shows the editor background. */
const STRIP = [['editorGroupHeader.connectedTabsBackground', EDITOR], EDITOR];
const ACTIVE_ICON = 'modernActivityBarItem.activeForeground / active item';
const HIGH_CONTRAST = ['hc-black', 'hc-light'] as const;

/** A minimum for dark and light themes, and another one for high contrast themes. */
const minimums = (normal: number, highContrast: number): Measure['minimum'] => ({ vs: normal, 'vs-dark': normal, 'hc-black': highContrast, 'hc-light': highContrast });
const TEXT = minimums(4.5, 7);

type Change = readonly [before: string, after: (Pick<Measure, 'color' | 'on' | 'minimum'> & Partial<Measure>) | null, types?: readonly UiTheme[]];

/** The rules of a task: the label of each check in the reference, and what it measures now. It keeps its label by default. */
const rules = (task: string, why: string, checks: readonly Change[]): Rule[] => checks.map(([before, after, types]) => ({
  task: `${task} (#68)`, why, ...(types ? { types } : {}), before, after: after === null ? null : { label: before, information: false, ...after },
}));

export const RULES: readonly Rule[] = [
  ...rules(
    'Part 2, Git colors of a selected file',
    'a focused list gives a selected file the color of the selection, not its Git color (iconlabel.css): the Git color only shows on the selection of a list without the focus',
    ['modified', 'added', 'deleted', 'untracked', 'conflicting'].map((state) => `gitDecoration.${state}ResourceForeground`).map((color) => [
      `${color} / list.activeSelectionBackground`,
      { label: `${color} / list.inactiveSelectionBackground`, color, on: ['list.inactiveSelectionBackground', ...SIDE_BAR], minimum: 3 },
    ]),
  ),
  ...rules(
    'Part 2, find widget',
    'the text found has the color that the theme gives to the current match, or to the other ones (findWidget.ts). Without it, the text keeps its own color, measured with the one of the editor as before',
    [
      ['Find: text / current match', { color: ['editor.findMatchForeground', 'editor.foreground'], on: ['editor.findMatchBackground', EDITOR], minimum: TEXT }],
      ['Find: text / other matches', { color: ['editor.findMatchHighlightForeground', 'editor.foreground'], on: ['editor.findMatchHighlightBackground', EDITOR], minimum: TEXT }],
    ],
  ),
  ...rules(
    'Part 2, selected text of the terminal',
    'the minimum contrast of the terminal also corrects the selected text, on the selection, with both renderers of xterm.js (CellColorResolver.ts and TextureAtlas.ts, DomRendererRowFactory.ts)',
    [['Terminal: selected text', { color: ['terminal.selectionForeground', 'terminal.foreground'], on: ['terminal.selectionBackground', ...TERMINAL], terminalContrast: 4.5, minimum: TEXT }]],
  ),
  ...rules(
    'Part 2, debug console',
    'the debug console is in the panel (debug.contribution.ts, viewPane.ts), not on the background of the terminal',
    [
      ['Debug console: selection visible', { color: 'selection.background', on: PANEL, minimum: minimums(1.35, 2) }],
      ...['debugConsole.infoForeground', 'debugConsole.warningForeground', 'debugConsole.errorForeground', 'debugConsole.sourceForeground'].flatMap((color) => {
        const label = `Debug console: ${color.replace('debugConsole.', '')}`;
        return [[label, { color, on: PANEL, minimum: TEXT }], [`${label} selected`, { color, on: ['selection.background', ...PANEL], minimum: 4.5 }]] as const;
      }),
    ],
  ),
  ...rules(
    'Part 2, gutter',
    'the gutter of the editor has its own background (margin.css), under the line numbers, the changes and the icon that runs a test',
    [
      ['Line numbers', { color: 'editorLineNumber.foreground', on: GUTTER, minimum: TEXT }],
      ['Active line number', { color: 'editorLineNumber.activeForeground', on: GUTTER, minimum: TEXT }],
      ...['added', 'modified', 'deleted'].map((change) => [`Indicator editorGutter.${change}Background`, { color: `editorGutter.${change}Background`, on: GUTTER, minimum: 3 }] as const),
      ['Testing: testing.runAction / editor', { color: 'testing.runAction', on: GUTTER, minimum: 3 }],
    ],
  ),
  ...rules(
    'Part 2, transparent backgrounds',
    'a transparent side bar, panel or terminal is on the editor background, as everywhere else in the audit: 0.2.2 ignored its transparency under a selection, and read #00000000 as black',
    [
      ['Terminal: selection visible', { color: 'terminal.selectionBackground', on: TERMINAL, minimum: minimums(1.35, 3) }],
      ['Terminal: inactive selection visible', { color: 'terminal.inactiveSelectionBackground', on: TERMINAL, minimum: 1.25 }],
      ...['activeSelection', 'inactiveSelection', 'hover'].map((state) => [
        `list.${state}Foreground / list.${state}Background`, { color: `list.${state}Foreground`, on: [`list.${state}Background`, ...SIDE_BAR], minimum: TEXT },
      ] as const),
    ],
  ),
  // The Modern UI (workbench.experimental.modernUI), on by default, with its default tab style
  ...rules(
    'Part 3, editor tabs',
    'the active tab opens on the editor, in a group with or without the focus, and the others are on the strip of tabs (modernUI/browser/media/tabs.css)',
    [
      ['tab.activeForeground / tab.activeBackground', { label: 'modernEditorTab.activeForeground / editor.background', color: 'modernEditorTab.activeForeground', on: [EDITOR], minimum: TEXT }],
      ['tab.inactiveForeground / tab.inactiveBackground', { label: 'tab.inactiveForeground / editorGroupHeader.connectedTabsBackground', color: 'tab.inactiveForeground', on: STRIP, minimum: 4.5 }, ['vs', 'vs-dark']],
      ['tab.unfocusedActiveForeground / tab.unfocusedActiveBackground', null],
    ],
  ),
  ...rules(
    'Part 3, inactive tabs in high contrast',
    'the default tab style does not give them their own color back in high contrast (tabs.css): they keep the text color at 50%, which cannot reach 7:1 whatever the theme, hence an information',
    [[
      'tab.inactiveForeground / tab.inactiveBackground',
      { label: 'foreground (dimmed) / editorGroupHeader.connectedTabsBackground', color: 'foreground', on: STRIP, opacity: 50, minimum: 7, information: true }, HIGH_CONTRAST,
    ]],
  ),
  ...rules(
    'Part 3, titles of the panel',
    'the active title opens on the panel, with the color of the active tabs, and the others are on the strip of tabs (modernUI/browser/media/tabs.css)',
    [
      ['panelTitle.activeForeground / panel.background', { label: 'modernTab.activeForeground / panel.background', color: 'modernTab.activeForeground', on: PANEL, minimum: TEXT }],
      ['panelTitle.inactiveForeground / panel.background', { label: 'panelTitle.inactiveForeground / editorGroupHeader.connectedTabsBackground', color: 'panelTitle.inactiveForeground', on: STRIP, minimum: TEXT }],
    ],
  ),
  ...rules(
    'Part 3, icons of the Activity Bar',
    'the active icon has a background of its own, but not in high contrast (modernUI/browser/media/activityBar.css). These are the colors of icons, not of a text: 3:1 (WCAG 1.4.11), in high contrast too, as part 2 says',
    [
      ['activityBar.foreground / activityBar.background', {
        label: ACTIVE_ICON, color: 'modernActivityBarItem.activeForeground', on: [['activityBar.activeBackground', 'modernActivityBarItem.activeBackground'], ...ACTIVITY_BAR], minimum: 3,
      }, ['vs', 'vs-dark']],
      ['activityBar.foreground / activityBar.background', { label: ACTIVE_ICON, color: 'modernActivityBarItem.activeForeground', on: ACTIVITY_BAR, minimum: 3 }, HIGH_CONTRAST],
      ['activityBar.inactiveForeground / activityBar.background', { label: 'activityBar.inactiveForeground / modernActivityBar.background', color: 'activityBar.inactiveForeground', on: ACTIVITY_BAR, minimum: 3 }],
    ],
  ),
  ...rules(
    'Part 3, section titles of the side bar',
    'they have no background of their own (modernUI/browser/media/paneHeaders.css)',
    [['sideBarSectionHeader.foreground / sideBarSectionHeader.background', {
      label: 'sideBarSectionHeader.foreground / sideBar.background', color: 'sideBarSectionHeader.foreground', on: SIDE_BAR, minimum: TEXT,
    }]],
  ),
  ...rules(
    'Part 3, unstyled text of the debug console',
    'in the panel (part 2), a text without a color of its own has the one that the Modern UI gives to the panel (floatingPanels.css), not terminal.foreground',
    [
      ['Debug console: foreground', { color: ['surface.foreground', 'foreground'], on: PANEL, minimum: TEXT }],
      ['Debug console: foreground selected', { color: ['surface.foreground', 'foreground'], on: ['selection.background', ...PANEL], minimum: 4.5 }],
    ],
  ),
  ...rules(
    'Part 3, Command Center',
    'with the AI features, on by default, the agents widget replaces the classic box: its text has an opacity of 0.6 (agenttitlebarstatuswidget.css), on the title bar (modernUI/browser/media/commandCenter.css). At 60%, no dark text can reach 7:1, hence an information in light high contrast themes',
    [
      ['Command center: text', { color: 'commandCenter.foreground', on: TITLE_BAR, opacity: 60, minimum: TEXT }, ['vs', 'vs-dark', 'hc-black']],
      ['Command center: text', { color: 'commandCenter.foreground', on: TITLE_BAR, opacity: 60, minimum: 7, information: true }, ['hc-light']],
    ],
  ),
  ...rules(
    'Part 3, Command Center of an inactive window',
    'commandCenter.inactiveForeground is registered, and no style sheet reads it: VS Code never shows this color',
    [['Command center: text (inactive window)', null]],
  ),
  // The other categories (operator, punctuation, tag...) keep one scope each
  ...rules(
    'Part 5, syntax contrasts',
    `${SYNTAX_WHY}. A category has the ratio of its weakest context (decision 3). In high contrast, the selected text has editor.selectionForeground, which does not change`,
    (['keyword', 'function', 'string', 'number', 'class', 'comment', 'variable'] as const).flatMap((syntax): Change[] => [
      [`Token: ${syntax}`, { color: { syntax }, on: [EDITOR], minimum: TEXT }],
      [`Token: ${syntax} selected`, { color: { syntax }, on: ['editor.selectionBackground', EDITOR], minimum: 3 }, ['vs', 'vs-dark']],
      // Without a color, a cell shows the editor background
      [`Notebook: token ${syntax} / cell`, { color: { syntax }, on: [['notebook.cellEditorBackground', EDITOR], EDITOR], minimum: TEXT }],
    ]),
  ),
];
