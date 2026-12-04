// What the reports of general mode may change since the reference of the golden tests (REFERENCE in test/golden.ts).
// Nothing for now: every report of general mode is the one that the published package writes.
//
// A pull request that corrects a measure adds one rule for each check that it changes. The rule gives the check as the
// reference names it and what it becomes; test/golden-control.ts measures it again from the theme files, and the sources
// must write that result, at the same place. Everything else stays as the reference wrote it: the order of the checks,
// the pairs, achromatopsia, the warnings, the errors, and the wording of the text and Markdown reports. A difference
// without a rule fails, a rule that the sources do not apply fails, and so does a rule that changes no result of the
// scenarios: it needs a scenario that it changes.
//
//   {
//     task: 'Part 2, Git colors of a selected file (#68)',
//     why: 'the selection of a focused list replaces the Git color: it only shows on the inactive selection',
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
// When npm serves the next release, it becomes the reference, and this list is emptied.

import type { UiTheme } from '../src/theme.ts';

/** A color key, or several in the order in which VS Code reads them: the first one that has a color gives it. */
export type Key = string | readonly string[];

/** A contrast check, described by what VS Code shows. */
export interface Measure {
  /** The label of the check: the one that it had, or a new one. */
  label: string;
  /** The color on top: a text, an icon, a border or a selection. */
  color: Key;
  /** The colors under it, the closest first. The last one is opaque, such as `editor.background`. */
  on: readonly Key[];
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

export const RULES: readonly Rule[] = [];
