// What the reports of general mode may change since the reference of the golden tests (REFERENCE in test/golden.ts).
//
// A pull request that corrects a measure adds one rule for each check that it changes. The rule gives the check as the
// reference names it and what it becomes; test/golden-control.ts measures it again from the theme files, and the sources
// must write that result, at the same place. The warnings about the exceptions of a configuration that do nothing follow
// the results, as in the reference; renamedCheck() declares the only one that changes. Everything else stays as the
// reference wrote it: the order of the checks, the pairs, achromatopsia, the other warnings, the errors, and the wording
// of the text and Markdown reports, but for the texts of TEXT_CHANGES, each declared by itself. A difference without a rule
// fails, a rule that the sources do not apply fails, and so does a rule that changes no result of the scenarios: it needs a
// scenario that it changes. For example, a rule can be:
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
// Changes beyond one check, such as syntax pairs, have their own SYNTAX_CHANGES declarations.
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

// The published 0.3.0 already contains the changes of #68. New differences need new declarations.
export const TEXT_CHANGES: readonly TextChange[] = [];
export const SYNTAX_CHANGES: readonly SyntaxChange[] = [];
export const RULES: readonly Rule[] = [
  {
    task: 'Text on an inactive selection in high contrast (#86)',
    why: 'a high contrast theme draws selected text in editor.selectionForeground with or without the focus (viewLine.ts, selections.ts); only the background of the selection follows the focus (selections.css)',
    types: ['hc-black', 'hc-light'],
    before: 'Editor: text / inactive selection',
    after: {
      label: 'Editor: text / inactive selection',
      color: 'editor.selectionForeground',
      on: ['editor.inactiveSelectionBackground', 'editor.background'],
      minimum: 7,
      information: false,
    },
  },
];
