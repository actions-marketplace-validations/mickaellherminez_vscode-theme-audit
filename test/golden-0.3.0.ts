// Frozen declarations of the changes between npm 0.3.0 and npm 0.4.0, used only by the control's regression tests.
// The archived 0.2.2 outputs predate them: a test that compares those outputs with the current sources applies the
// declarations of test/golden-0.2.2.ts, then these ones, then the current ones of test/golden-rules.ts. Current golden
// comparisons never import this file: the published 0.4.0 already contains these changes. Keep these cases when the
// active reference advances.
import type { Rule } from './golden-rules.ts';

export const LEGACY_0_3_0_RULES: readonly Rule[] = [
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
