# The checks

Every check of the audit, with the colors it reads, its minimum and where that minimum comes from. The label is the one of the report (`label` in the JSON report). The checks run in this order.

## How a check is measured

- **Contrast:** the contrast ratio of [WCAG 2.2](https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio), from the relative luminance of each color, between 1:1 and 21:1. A transparent background is first composed on what is behind it: the side bar for a list, the terminal or the panel for their selections, the editor background for the rest, the side bar, the terminal and the panel included. A transparent text is then composed on its background. The report gives both colors after composition.
- **Minimums:** 4.5:1 for text ([1.4.3 Contrast (Minimum)](https://www.w3.org/TR/WCAG22/#contrast-minimum), level AA), 3:1 for indicators, borders, icons and lines ([1.4.11 Non-text Contrast](https://www.w3.org/TR/WCAG22/#non-text-contrast)). **In a high contrast theme** (`hc-black`, `hc-light`), every minimum of 4.5 becomes 7 ([1.4.6 Contrast (Enhanced)](https://www.w3.org/TR/WCAG22/#contrast-enhanced), level AAA), except the selected text of the debug console. Two texts that VS Code dims are then given for information (see [below](#text-that-vs-code-dims)). The minimums for a selection or the current line (1.2 to 3) are project rules: they make sure that the selection shows, not that a text is readable.
- **Main text:** the editor, the terminal, the side bar and the notebook cells need 4.5:1, or 7:1 in strict mode and in high contrast.
- **Colors read:** by default, the colors that VS Code 1.147.0 shows: the theme, then the defaults of VS Code. A check whose color the audit cannot resolve has the status `missing`, which is information: neither the theme, nor the defaults of VS Code, nor the colors of the extension give one. It does not prove that VS Code shows nothing there: a view may choose a color in its own code, which the audit follows only for the terminal and the notebook cells. In strict mode, only the colors that the theme sets count, and a missing one is a failure.
- **The interface that VS Code shows by default:** VS Code 1.147.0 shows its Modern UI (`workbench.experimental.modernUI`, on by default), with the tab style `connected` and the AI features. General mode measures this display. The classic layout, without the Modern UI, shows other keys for the tabs, the panel and section titles, the Activity Bar, the unstyled text of the debug console and the background of the Command Center: they are not measured. Without the AI features (`chat.disableAIFeatures`, `chat.agentsControl.enabled`), the Command Center is another box, which is not measured either. Strict mode measures the classic layout.
- **Limit, a transparent side bar, panel or terminal:** the audit composes it on `editor.background`, which is not what VS Code 1.147.0 draws there. The panel is behind the terminal. Behind the side bar and the panel, VS Code draws `modernUI.shellBackground`, by default the color of the title bar; without its Modern UI (`workbench.experimental.modernUI`, on by default), it draws a fixed color for each type of theme. For such a theme, these measures can differ from what the screen shows.
- **Color difference:** CIEDE2000 (ΔE2000), as specified in CIE 15:2004, implemented after G. Sharma, W. Wu and E. N. Dalal, *Color Research & Application* 30(1), 2005, and checked against their test data. The report also gives the CIE76 difference (the distance in CIELAB) for information.

In the tables, *4.5* means 4.5:1, and 7:1 in high contrast. A configuration (`.vscode-theme-audit.json`, see the [README](../README.md#configuration)) can change the minimums 4.5, 7 and 3, and the CIEDE2000 minimum of 7, and ignore a check by its label with a reason.

## Editor

| Label | Text | Background | Minimum |
| --- | --- | --- | --- |
| `Editor: text / background` | `editor.foreground` | `editor.background` | main text |
| `Editor: text / current line` | `editor.foreground` | `editor.lineHighlightBackground` (or the background) | main text |
| `Editor: selection visible on the background` | `editor.selectionBackground` | `editor.background` | 1.35 (3 in high contrast) |
| `Editor: selected text` | `editor.foreground` (`editor.selectionForeground` in high contrast) | `editor.selectionBackground` | 4.5 |
| `Editor: inactive selection visible` | `editor.inactiveSelectionBackground` | `editor.background` | 1.25 |
| `Editor: text / inactive selection` | `editor.foreground` (`editor.selectionForeground` in high contrast, in general mode) | `editor.inactiveSelectionBackground` | 4.5 |
| `Editor: selection distinct from the current line` | `editor.selectionBackground` | `editor.lineHighlightBackground` | 1.2 |
| `Find: text / current match` | `editor.findMatchForeground` (or `editor.foreground`) | `editor.findMatchBackground` | 4.5 |
| `Find: border of the current match` | `editor.findMatchBorder` | `editor.background` | 3 |
| `Find: text / other matches` | `editor.findMatchHighlightForeground` (or `editor.foreground`) | `editor.findMatchHighlightBackground` | 4.5 |
| `Occurrences: border` | `editor.selectionHighlightBorder` (or `editor.wordHighlightBorder`) | `editor.background` | 2 (3 in high contrast) |
| `Line numbers` | `editorLineNumber.foreground` | `editorGutter.background` | 4.5 |
| `Active line number` | `editorLineNumber.activeForeground` | `editorGutter.background` | 4.5 |
| `Cursor` | `editorCursor.foreground` | `editor.background` | 3 |
| `Indicator <key>` | `editorError.foreground`, `editorWarning.foreground`, `editorInfo.foreground` | `editor.background` | 3 |
| `Indicator <key>` | `editorGutter.addedBackground`, `editorGutter.modifiedBackground`, `editorGutter.deletedBackground` | `editorGutter.background` | 3 |
| `Bracket pair 1` to `3` | `editorBracketHighlight.foreground1` to `3` | `editor.background` | 4.5 |
| `Focus indicator` | `focusBorder` | `editor.background` | 3 |

**The gutter**, on the left of the code, has its own background, `editorGutter.background` (`margin.css`), whose default is the editor background. The line numbers, the changes and the icon that runs a test are there.

**The text found** has the color that the theme gives to the current match, or to the other ones (`findWidget.ts`). VS Code has no default for these two keys: when the theme leaves one out, the text keeps its syntax colors on these matches. The audit then measures the text color of the editor, and not each syntax color. When a search finds more than 1,000 matches, VS Code no longer gives the other ones their text color (`findDecorations.ts`): the audit does not measure that case.

## Terminal and debug console

The terminal background is `terminal.background`; when VS Code has no color for it, the terminal shows `panel.background`, and so does the audit. By default, the text of the terminal is measured as the terminal shows it: xterm.js, the terminal of VS Code, darkens or lightens each character until it reaches 4.5:1 on what is behind it, the terminal background or a selection (`terminal.integrated.minimumContrastRatio`). VS Code makes this correction, not the theme: the color that the theme sets can have less contrast than the one measured. Without a configuration that raises the minimum, a text of the terminal can then fail only in high contrast, where it needs 7:1. In strict mode, the colors of the theme are measured as they are.

| Label | Text | Background | Minimum |
| --- | --- | --- | --- |
| `Terminal: text / background` | `terminal.foreground` | terminal background | main text |
| `Terminal: selection visible` | `terminal.selectionBackground` | terminal background | 1.35 (3 in high contrast) |
| `Terminal: selected text` | `terminal.selectionForeground` (or `terminal.foreground`), after the correction on the selection | `terminal.selectionBackground` | 4.5 |
| `Terminal: inactive selection visible` | `terminal.inactiveSelectionBackground` | terminal background | 1.25 |
| `Terminal ANSI <name>` | `terminal.ansi<name>`, the 16 ANSI colors | terminal background | 4.5; 3 for `Black` and `BrightBlack`. Not checked: `Black` in a dark theme, `White` and `BrightWhite` in a light theme that is not high contrast, which are meant for the opposite background |
| `Debug console: selection visible` | `selection.background` | `panel.background` | 1.35 (2 in high contrast) |
| `Debug console: <name>` | `foreground` (the key `surface.foreground`), `debugConsole.infoForeground`, `debugConsole.warningForeground`, `debugConsole.errorForeground`, `debugConsole.sourceForeground` | `panel.background` | 4.5 |
| `Debug console: <name> selected` | the same | `selection.background` | 4.5, also in high contrast |

**The debug console** is a view of the panel (`debug.contribution.ts`, `viewPane.ts`), on its background and not on the one of the terminal. The minimum contrast of the terminal does not apply there, and a selected text keeps its color.

- `Debug console: foreground` is a text that has no color of its own, such as a command typed there once it has run. The Modern UI gives the panel the color `surface.foreground` (`floatingPanels.css`), whose default is `sideBar.foreground`. When the theme gives neither, the text has the key `foreground`.
- `debugConsole.infoForeground` is also the color of the standard output of a debugged program (`debugSession.ts`, `replViewer.ts`), except the parts that the program colors itself.

## Interface

Each of these checks is labeled with its two keys, `<text> / <background>`, unless the table gives its label. A transparent list background is composed on the side bar.

The rows of the tabs, of the panel and section titles and of the Activity Bar are those of the Modern UI (style sheets in `modernUI/browser/media`).

| Text | Background | Minimum |
| --- | --- | --- |
| `sideBar.foreground` | `sideBar.background` | main text |
| `list.activeSelectionForeground`, `list.inactiveSelectionForeground`, `list.hoverForeground` | the matching `...Background` | 4.5 |
| `list.highlightForeground`, `descriptionForeground`, `list.errorForeground`, `list.warningForeground` | `sideBar.background` | 4.5 |
| `sideBarSectionHeader.foreground`, the section titles of the side bar, which have no background of their own | `sideBar.background` | 4.5 |
| `modernActivityBarItem.activeForeground`, the active icon. Label: `modernActivityBarItem.activeForeground / active item` | `activityBar.activeBackground` when the theme gives it, otherwise `modernActivityBarItem.activeBackground`, both over `modernActivityBar.background`. In high contrast, the active icon has no background of its own: `modernActivityBar.background` | 3 |
| `activityBar.inactiveForeground`, the other icons | `modernActivityBar.background`, whose default is `activityBar.background` | 3 |
| `activityBarBadge.foreground`, `badge.foreground` | `activityBarBadge.background`, `badge.background` | 4.5 |
| `statusBar.foreground`, `statusBar.debuggingForeground`, `statusBarItem.remoteForeground` | the matching background | 4.5 |
| `statusBarItem.prominentForeground` | `statusBarItem.prominentBackground` and `statusBarItem.prominentHoverBackground` | 4.5 |
| `titleBar.activeForeground`, `titleBar.inactiveForeground` | the matching background | 4.5 |
| `modernEditorTab.activeForeground`, the active tab of the editor, in a group with or without the focus | `editor.background` | 4.5 |
| `tab.inactiveForeground`, the other tabs, in dark and light themes | `editorGroupHeader.connectedTabsBackground`, the strip of tabs | 4.5 |
| `foreground` at 50%, the other tabs, in high contrast themes. Label: `foreground (dimmed) / editorGroupHeader.connectedTabsBackground` | `editorGroupHeader.connectedTabsBackground` | 7, information |
| `modernTab.activeForeground`, the active title of the panel | `panel.background` | 4.5 |
| `panelTitle.inactiveForeground`, the other titles of the panel | `editorGroupHeader.connectedTabsBackground` | 4.5 |
| `button.foreground` | `button.background` and `button.hoverBackground` | 4.5 |
| `button.secondaryForeground` | `button.secondaryBackground` and `button.secondaryHoverBackground` | 4.5 |
| `input.foreground`, `input.placeholderForeground` | `input.background` | 4.5 |
| `dropdown.foreground` | `dropdown.background` | 4.5 |
| `editorWidget.foreground`, `editorHoverWidget.foreground` | the matching background | 4.5 |
| `editorSuggestWidget.foreground`, `editorSuggestWidget.highlightForeground` | `editorSuggestWidget.background` | 4.5 |
| `editorSuggestWidget.selectedForeground` | `editorSuggestWidget.selectedBackground` | 4.5 |
| `notifications.foreground`, `quickInput.foreground`, `menu.foreground` | the matching background | 4.5 |
| `quickInputList.focusForeground`, `menu.selectionForeground`, `peekViewResult.selectionForeground` | the matching background | 4.5 |
| `peekViewTitleLabel.foreground` | `peekViewTitle.background` | 4.5 |
| `breadcrumb.foreground` | `breadcrumb.background` | 4.5 |
| `textLink.foreground`, `settings.headerForeground` | `editor.background` | 4.5 |
| `textPreformat.foreground` | `textCodeBlock.background` | 4.5 |
| `inputValidation.errorForeground` | `inputValidation.errorBackground` | 4.5 |
| `keybindingLabel.foreground` | `keybindingLabel.background` | 4.5 |
| `gitDecoration.<state>ResourceForeground` (modified, added, deleted, untracked, conflicting) | `sideBar.background` | 4.5 |
| `gitDecoration.ignoredResourceForeground` | `sideBar.background` | 3 |
| `gitDecoration.<state>ResourceForeground` (the same five) | `list.inactiveSelectionBackground`: a selected file keeps the color of its Git state when its list does not have the focus | 3 |

**The strip of tabs**, `editorGroupHeader.connectedTabsBackground`, has the default `editorGroupHeader.tabsBackground`, the key that themes usually give. High contrast themes have no default for it: the strip then shows `editor.background`, and so does the audit. `modernEditorTab.activeForeground` and `modernTab.activeForeground` have the default `list.inactiveSelectionForeground`, then `foreground`. The default background of the active icon is the one of an active tab, `list.inactiveSelectionBackground`.

In a list that has the focus, the color of the selection replaces the one of the Git state (`iconlabel.css`): `list.activeSelectionForeground` on `list.activeSelectionBackground` is measured above.

In high contrast themes, a few defaults of VS Code are meant for another text, and are checked too, labeled with their keys: `terminal.foreground / terminalStickyScrollHover.background`, and in `hc-light` `textPreformat.foreground / textPreformat.background`, `debugView.exceptionLabelForeground / debugView.exceptionLabelBackground` and `statusBarItem.warningForeground / statusBarItem.warningBackground` (4.5, so 7).

**Transparent status bar item backgrounds** (`statusBarItem.remoteBackground`, `statusBarItem.prominentBackground`, `statusBarItem.prominentHoverBackground` and, in high contrast light, `statusBarItem.warningBackground`) are composed on `editor.background`, rather than the status bar. This approximation applies in both modes; these ratios can differ from what VS Code shows.

## Recent surfaces

| Label | Text | Background | Minimum |
| --- | --- | --- | --- |
| `Chat: slash command / its background` | `chat.slashCommandForeground` | `chat.slashCommandBackground` | 4.5 |
| `Chat: avatar` | `chat.avatarForeground` | `chat.avatarBackground` | 4.5 |
| `Chat: <key> / side bar` | `chat.editedFileForeground`, `chat.linesAddedForeground`, `chat.linesRemovedForeground` | `sideBar.background` | 4.5 |
| `Inline chat: text` | `inlineChat.foreground` | `inlineChat.background` | 4.5 |
| `Inline chat: placeholder` | `inlineChatInput.placeholderForeground` | `inlineChatInput.background` | 4.5 |
| `Testing: <key> / side bar` | `testing.iconPassed`, `testing.iconFailed`, `testing.iconErrored`, `testing.iconQueued`, `testing.iconSkipped`, `testing.iconUnset` | `sideBar.background` | 3 |
| `Testing: testing.runAction / editor` | `testing.runAction`, the icon that runs a test | `editorGutter.background` | 3 |
| `Notebook: text / cell` | `editor.foreground` | `notebook.cellEditorBackground` (the editor background when VS Code has none) | main text |
| `Notebook: token <category> / cell` | the color of each syntax category below that must stay distinct; in general mode, its weakest context | `notebook.cellEditorBackground` (the editor background when VS Code has none) | 4.5 |
| `Notebook: border of the focused cell` | `notebook.focusedCellBorder` | `notebook.editorBackground` | 3 |
| `Merge: text / <key>` | `editor.foreground` | `mergeEditor.change.background`, `mergeEditor.change.word.background`, `mergeEditor.changeBase.background`, `mergeEditor.changeBase.word.background`, `mergeEditor.conflictingLines.background` | 4.5 |
| `Merge: unhandled conflict`, `Merge: handled conflict` | `mergeEditor.conflict.unhandledFocused.border`, `mergeEditor.conflict.handledFocused.border` | `editor.background` | 3 |
| `Multi-diff: text / header` | `foreground` | `multiDiffEditor.headerBackground` | 4.5 |
| `Symbol: <key> / side bar` and `/ suggestions` | each `symbolIcon.*Foreground` | `sideBar.background`, `editorSuggestWidget.background` | 3 |
| `Git graph: line 1` to `5` | `scmGraph.foreground1` to `5` | `sideBar.background` | 3 |
| `Git graph: <key>` | `scmGraph.historyItemRefColor`, `scmGraph.historyItemRemoteRefColor`, `scmGraph.historyItemBaseRefColor` | `sideBar.background` | 3 |
| `Git graph: <key> / hover` | `scmGraph.historyItemHoverAdditionsForeground`, `scmGraph.historyItemHoverDeletionsForeground` | `editorHoverWidget.background` | 4.5 |
| `Command center: text` | `commandCenter.foreground` at 60% | `titleBar.activeBackground` | 4.5. Information in `hc-light` (see [below](#text-that-vs-code-dims)) |
| `Agent sessions: panel text` | `agentsPanel.foreground` | `agentsPanel.background` | 4.5 |
| `Agent sessions: input`, `Agent sessions: placeholder` | `agentsChatInput.foreground`, `agentsChatInput.placeholderForeground` | `agentsChatInput.background` | 4.5 |
| `Agent sessions: badges` | `agentsBadge.foreground` | `agentsBadge.background` | 4.5 |

`commandCenter.inactiveForeground` is not measured: VS Code 1.147.0 registers this key, but none of its style sheets reads it.

### Text that VS Code dims

VS Code draws two texts partly transparent, whatever the theme. The color measured is the one that shows: the exact mix of the color of the theme and of the background, rounded once for each channel.

- **The Command Center, at 60%.** With the AI features, on by default, a widget of the agents takes the place of the classic box. Its text has an opacity of 0.6 (`agentTitleBarStatusWidget.ts`), and the Modern UI makes its background transparent, so it shows on the title bar (`commandCenter.css`).
- **The tabs that are not active, in high contrast themes, at 50%.** The Modern UI draws these tabs with `foreground` at 50% (`tabs.css`). The default tab style gives them back `tab.inactiveForeground`, but not in high contrast.

Such a text has less contrast than the colors that the theme gives. Over every possible background, the best ratios are:

| Text | Light text | Dark text |
| --- | ---: | ---: |
| At 50% | 5.37:1 | 3.97:1 |
| At 60% | 7.38:1 | 5.74:1 |

Two results are then always information (`"information": true`): the report has their value and their minimum, and they are never failures.

- **The tabs that are not active, in high contrast themes:** no text reaches 7:1 at 50%.
- **The Command Center of `hc-light` themes:** no dark text reaches 7:1 at 60%. The type of the theme decides, not its colors, so this is also true with a dark title bar, where a light text can reach 7:1. On a title bar `#000000`, `#FFFFFF` has 7.37:1, and `#333333` has 1.27:1, which is not a failure either.

The Command Center of the other themes can fail: it needs 4.5:1 in dark and light themes, and 7:1 in `hc-black`, where white text reaches it on a gray title bar up to `#181818`. The text is not always enough: at 60% on `#007ACC`, neither white (2.58:1) nor black (2.98:1) reaches 4.5:1, so the title bar has to change too.

A configuration that changes `enhancedText` changes the minimum of these two results, which stay information.

## Syntax

**General mode measures seven categories in the contexts that VS Code gives to common code.** Keywords, functions, strings, numbers, classes, comments and variables are each measured in several contexts: 90 in all, in TypeScript, JavaScript, Python, Rust and Go. Each context has the stack of scopes that VS Code 1.147.0 gives to a word of real code, read in its scope inspector, and, in TypeScript and JavaScript, the semantic token of its language server. [The syntax contexts](syntax-contexts.md) lists them, with what each role is.

| Category | Contexts measured |
| --- | --- |
| keyword | control and declaration keywords |
| function | declarations and calls of functions and methods |
| class | declarations of classes and other types, and references to a type |
| variable | references to a variable; declarations of variables, constants and parameters |
| string, number | literals |
| comment | line comments |

- **The color of a context** is the one that VS Code shows for its whole stack: the rules of `tokenColors`, as VS Code resolves them (a rule `meta.definition entity.name.function` colors a declaration, not a call; a rule `source.python entity.name.function` colors Python only), then, when the theme sets `"semanticHighlighting": true`, its rules of `semanticTokenColors` for the semantic token. A context that no rule colors takes the editor text color.
- **A contrast check of a category is that of its weakest context**, the first one in the order of the table when two are equal. The report names it (`context` in the JSON report), and the maintainer review gives the other contexts below the minimum and those that reach it. This holds for `Token: <category>`, `Token: <category> selected` outside high contrast and `Notebook: token <category> / cell`. In high contrast, the selected text has `editor.selectionForeground`, which does not change.
- **Two categories are compared within one language, on their main role**: control keywords, function and class declarations, variable references, literals and line comments. The smallest difference among the pairs of these contexts counts; the report names the two contexts (`contexts` in the JSON report). Two contexts with the same stack and the same semantic token are one place of the code, and are not compared with each other. See [Colors that must stay distinct](#colors-that-must-stay-distinct).
- **The other roles** (declaration keywords, function calls, type references, declarations of variables, constants and parameters) are compared too, for information only: the maintainer review lists the pairs below 7 whose colors the main roles do not compare already. They change no status and no exit code.
- **The JSON report** gives each context once, with its color and the rule that gives it (`syntax` in the JSON report, see [the report format](report-format.md)).

**Limits.**

- Real code has more scopes than these contexts, and other grammars give other ones. A rule for a scope that no context has is not measured.
- Python variables passed as arguments of a call have other scopes, which the measure of Python variables does not cover.
- The semantic colors are measured for TypeScript and JavaScript only, with the tokens of the language server of VS Code. Extensions for other languages, such as Python, Rust or Go, can add semantic tokens, and so semantic colors, which are not measured.
- An extension that injects a grammar (`injectTo` in its `package.json`) into a measured language can change these scopes. The audit does not apply it; the maintainer review says so. A theme file audited alone has no `package.json`, and nothing is said then.
- Constants in capital letters have scopes of their own in Python, Rust and Go (`constant.other.caps`, `variable.other.constant.go`). They count among the declarations of variables; when one of them is the weakest context, the review says that it is a constant.

**The other categories keep one representative scope**, in both modes, as VS Code resolves it (a rule for `keyword` also colors `keyword.operator`):

| Category | Scope | Category | Scope |
| --- | --- | --- | --- |
| operator | `keyword.operator` | regex | `string.regexp` |
| punctuation | `punctuation` | JSON key | `support.type.property-name.json` |
| tag | `entity.name.tag` | invalid | `invalid` |
| attribute | `entity.other.attribute-name` | | |

**Strict mode** measures each of the seven categories with one scope too, as version 0.2.2 does, and without the semantic colors. A category that no rule colors is then `missing`, except `variable`:

| Category | Scope | Category | Scope |
| --- | --- | --- | --- |
| comment | `comment` | number | `constant.numeric` |
| keyword | `keyword` | class | `entity.name.class` |
| function | `entity.name.function` | variable | `variable` |
| string | `string` | | |

| Label | Text | Background | Minimum |
| --- | --- | --- | --- |
| `Token: <category>` | the category | `editor.background` | 4.5 |
| `Token: <category> selected` | the category (`editor.selectionForeground` in high contrast) | `editor.selectionBackground` | 3 (7 in high contrast) |
| `Semantic: <selector>` | the color of each rule of `semanticTokenColors` | `editor.background` | 4.5 |
| `Semantic: <selector> selected` | the same (`editor.selectionForeground` in high contrast) | `editor.selectionBackground` | 3 (7 in high contrast) |

The semantic checks run when the theme sets `"semanticHighlighting": true`, since VS Code shows the semantic colors only then; in strict mode, always.

## Styles (WCAG 1.4.1)

[WCAG 2.2, 1.4.1 Use of Color](https://www.w3.org/TR/WCAG22/#use-of-color): information must not rely on color alone. The check passes when the font style of the scope, as VS Code resolves it, has the style. Outside strict mode these are information (`"information": true`), since the syntax also shows these tokens (`//`, `#`...) and VS Code itself strikes through deprecated code and underlines errors with diagnostics.

| Label | Scope | Style |
| --- | --- | --- |
| `Style (WCAG 1.4.1): comment in italic` | `comment` | italic |
| `Style (WCAG 1.4.1): invalid code underlined` | `invalid` | underline |
| `Style (WCAG 1.4.1): deprecated code struck through` | `invalid.deprecated` | strikethrough |
| `Style (WCAG 1.4.1): link underlined` | `markup.underline.link` | underline |
| `Style (WCAG 1.4.1): Markdown heading in bold` | `markup.heading` | bold |
| `Style (WCAG 1.4.1): Markdown bold in bold` | `markup.bold` | bold |
| `Style (WCAG 1.4.1): Markdown italic in italic` | `markup.italic` | italic |
| `Style (WCAG 1.4.1): deprecated semantic token struck through` | the semantic rule `*.deprecated` (with semantic highlighting) | strikethrough |

## Colors that must stay distinct

These pairs are compared in each vision (`distinctions` in the JSON report). A pair passes when its CIEDE2000 difference is at least 7 in every vision: a project rule, not a standard. Where the color of one of the two is missing, the pair is left out.

| Group | Colors | Pairs |
| --- | --- | --- |
| Syntax | keyword, function, string, number, class, comment, variable (see [Syntax](#syntax)); in general mode, their contexts of the main role in each language | every pair of the seven |
| Alerts | `editorError.foreground`, `editorWarning.foreground`, `editorInfo.foreground` | error / warning, error / info |
| Changes | `editorGutter.addedBackground`, `editorGutter.modifiedBackground`, `editorGutter.deletedBackground` | added / deleted, added / modified, modified / deleted |
| Tests | `testing.iconPassed`, `testing.iconFailed` | test passed / test failed |
| Git graph | `scmGraph.foreground1` to `5` | every pair of the five |

A pair is measured only when both of its colors exist. A pair that is not measured has no entry in `distinctions`, and the reports count it apart, neither distinct nor confused.

A transparent color is measured as it shows: composed on the background where VS Code 1.147.0 draws it, then simulated and compared, as the contrast checks compose theirs. An opaque color is measured as it is. A transparent background is first composed on the editor background. The colors that the report gives for a pair (`colors`) are those measured, so that its difference can be measured again from them.

| Colors | Background | Where VS Code draws them |
| --- | --- | --- |
| Syntax colors | `editor.background` | The text of the editor (`.monaco-editor`, `editor.css`). Confirmed in the sources |
| Error, warning, info | `editor.background` | The squiggles under the text of the editor (`codeEditorWidget.ts`). Confirmed |
| Added, modified, deleted | `editorGutter.background`, whose default is the editor background | The gutter of the editor (`.monaco-editor .margin` in `margin.css`, `dirtydiffDecorator.css`). Confirmed |
| Test passed, test failed | `sideBar.background`, `panel.background` and `editorGutter.background`: the place where the pair is the closest counts | The Test Explorer in the side bar, the Test Results in the panel (`testing.contribution.ts`) and the gutter of the editor (`testingDecorations.ts`). Confirmed in their default places |
| Git graph lines | `sideBar.background` | The Source Control views, in the side bar by default (`scm.contribution.ts`). An approximation: a user can move these views to the panel |

What is under a color can also depend on what the user does: a line highlighted as current or selected, a view moved to another place. The audit measures the default places above. Before version 0.2.1, the transparency of these colors was ignored, as in the audit of 365 Day & Night, whose colors to tell apart are all opaque: the colors and the minimum do not change, only what is measured.

The visions (`view`), and the models of each one: the smallest difference among the models counts, since the models disagree and the pair must stay distinct with all of them. Only the complete forms of color blindness, the dichromacies, are simulated. The partial forms (protanomaly, deuteranomaly, tritanomaly), more frequent and less severe, are not evaluated: the audit of 365 Day & Night gives them in the scores of its own report, for information (Machado 2009, severities 0.1 to 0.9), and this package does not port those scores.

| View | Models |
| --- | --- |
| `normal` | none |
| `protan` (protanopia) | Machado 2009, Brettel 1997, Viénot 1999 |
| `deutan` (deuteranopia) | Machado 2009, Brettel 1997, Viénot 1999 |
| `tritan` (tritanopia) | Brettel 1997 |

- G. M. Machado, M. M. Oliveira and L. A. F. Fernandes, "A Physiologically-based Model for Simulation of Color Vision Deficiency", *IEEE Transactions on Visualization and Computer Graphics* 15(6), 2009, p. 1291–1298, [DOI 10.1109/TVCG.2009.113](https://doi.org/10.1109/TVCG.2009.113). Severity 1.0 (dichromacy).
- H. Brettel, F. Viénot and J. D. Mollon, "Computerized simulation of color appearance for dichromats", *Journal of the Optical Society of America A* 14(10), 1997, p. 2647–2655.
- F. Viénot, H. Brettel and J. D. Mollon, "Digital video colourmaps for checking the legibility of displays by dichromats", *Color Research & Application* 24(4), 1999, p. 243–252.

The implementations are checked against the published matrices of Machado et al. and against [DaltonLens-Python](https://github.com/DaltonLens/DaltonLens-Python) for Brettel and Viénot (see [test/data/README.md](../test/data/README.md)).

**Achromatopsia** (`achromatopsia` in the JSON report): the seven syntax colors seen without color (the luminance only), every pair with its ΔE2000. In general mode, the same contexts as in the other visions are compared. Information only: without color, syntax colors often differ only in lightness.

## Differences between the two modes

The tables above describe general mode, the default, which follows what VS Code shows. Strict mode (`--strict`) keeps the measures of the audit of 365 Day & Night: the tests check that it gives the same results on its 48 themes. It has the checks of [the next section](#strict-mode-only), and these differences:

| Checks | General mode | Strict mode |
| --- | --- | --- |
| Every check | The colors of the theme, then the defaults of VS Code. A missing one is information | The colors of the theme only. A missing one is a failure. The inline chat, the notebooks, the Command Center and the agent sessions also have the defaults of VS Code |
| Main text | 4.5:1, and 7:1 in high contrast | 7:1 |
| `Editor: text / inactive selection` | `editor.selectionForeground` in high contrast, otherwise `editor.foreground` | `editor.foreground` |
| `Find: text / current match`, `Find: text / other matches` | `editor.findMatchForeground`, `editor.findMatchHighlightForeground`, otherwise `editor.foreground` | `editor.foreground` |
| `Line numbers`, `Active line number`, `Indicator editorGutter.…`, `Testing: testing.runAction / editor` | On `editorGutter.background` | On `editor.background` |
| `Terminal: text / background`, `Terminal: selected text`, `Terminal ANSI …` | The color that the terminal shows, after its minimum contrast | The color that the theme sets |
| `Debug console: …` | On `panel.background`. A text without a color of its own is `surface.foreground`, then `foreground` | On the terminal background. A text without a color of its own is `terminal.foreground` |
| The tabs of the editor, the titles of the panel, the section titles of the side bar and the icons of the Activity Bar | The colors of the Modern UI | The colors of the classic layout |
| The icons of the Activity Bar | 3:1, also in high contrast. They follow the threshold `nonText` of a configuration | As text: 4.5:1, and 7:1 in high contrast. They follow the thresholds `text` and `enhancedText` |
| `Command center: text` | At 60%, on the title bar. Information in `hc-light` | The color of the theme |
| The tabs that are not active, in high contrast | `foreground` at 50%. Information | `tab.inactiveForeground` |
| The five Git colors on the selection of a list | `list.inactiveSelectionBackground` | `list.activeSelectionBackground` |
| A selection, or the background of an item of a list, on a transparent side bar, panel or terminal | That part is first composed on `editor.background` | The transparency of that part is ignored |
| `Terminal ANSI …`, `Symbol: …` | The keys that the theme sets and those that VS Code knows | The keys that the theme sets |
| `Token: …`, `Notebook: token …` and the syntax pairs, for keyword, function, string, number, class, comment and variable | The contexts of [The syntax contexts](syntax-contexts.md), with the semantic colors when the theme enables them: the weakest context of each category, and the pairs of the main roles in each language | One scope for each category, without the semantic colors |
| `Token: …`, for a category that no rule colors | The text color of the editor | Missing, except `variable`, which has the text color of the editor |
| `Semantic: …` | When the theme enables the semantic colors | Always |
| `Style (WCAG 1.4.1): …` | Information | A failure |

**Labels.** A check has the same label in both modes, except these twelve, whose colors are not the same. Strict mode keeps the labels of version 0.2.2:

| Strict mode, and 0.2.2 | General mode |
| --- | --- |
| `tab.activeForeground / tab.activeBackground` | `modernEditorTab.activeForeground / editor.background` |
| `tab.inactiveForeground / tab.inactiveBackground` | `tab.inactiveForeground / editorGroupHeader.connectedTabsBackground`; in high contrast, `foreground (dimmed) / editorGroupHeader.connectedTabsBackground` |
| `panelTitle.activeForeground / panel.background` | `modernTab.activeForeground / panel.background` |
| `panelTitle.inactiveForeground / panel.background` | `panelTitle.inactiveForeground / editorGroupHeader.connectedTabsBackground` |
| `activityBar.foreground / activityBar.background` | `modernActivityBarItem.activeForeground / active item` |
| `activityBar.inactiveForeground / activityBar.background` | `activityBar.inactiveForeground / modernActivityBar.background` |
| `sideBarSectionHeader.foreground / sideBarSectionHeader.background` | `sideBarSectionHeader.foreground / sideBar.background` |
| `gitDecoration.<state>ResourceForeground / list.activeSelectionBackground`, for the five states | `gitDecoration.<state>ResourceForeground / list.inactiveSelectionBackground` |

Two checks are in strict mode only, since VS Code shows nothing else there to measure: `tab.unfocusedActiveForeground / tab.unfocusedActiveBackground` (the active tab has the same colors in a group without the focus) and `Command center: text (inactive window)`.

A configuration that ignores one of these checks in both modes needs an entry for each label. Each mode then warns that the label of the other one matches nothing. In general mode, the warning gives the label that replaces it. To use one mode without these warnings, give each mode its own file with `--config`.

## Strict mode only

`--strict` adds these checks, rules of [365 Day & Night](https://github.com/mickaellherminez/365-daynight-vscode-theme-ext):

| Label | What | Minimum |
| --- | --- | --- |
| `Status bar button / status bar` | `365DayNight.statusBarButton` on `statusBar.background` | 4.5 |
| `Status bar button distinct from the status bar text` | CIE76 difference between `365DayNight.statusBarButton` and `statusBar.foreground` | 15 |
| `Required key: <key>` | recent surfaces whose defaults in VS Code ignore the theme: chat, testing icons, Git graph, merge editor, multi-diff editor and 10 symbol icons (`PRIORITY_KEYS` in the API) | must be set |
| `Semantic: <selector>` | semantic rules that must be set: `variable.readonly`, `parameter`, `function`, `method`, `class`, `enum`, `interface`, `namespace`, `typeParameter`, `enumMember`, `property`, `variable.defaultLibrary`, `keyword`, `comment.documentation` | must be set, then 4.5 |

**Variety** (`variety` in the JSON report): the themes of one type in an extension must look different from each other. Each pair of themes is compared with the CIE76 difference of a few colors:

| Measure | Minimum (CIE76) |
| --- | --- |
| `editor.background` | 8 (4 in high contrast) |
| `sideBar.background` | 7 (4 in high contrast) |
| `activityBarBadge.background` | 25 |
| `syntax`: the difference of the keyword colors of the two themes, then of their function, string, number, class and comment colors; the mean of the six | 18 |
| `statusBar.background` | information |

At most 3 themes of one type may share a hue family, for the editor background and for the accent (`activityBarBadge.background`): 8 sectors of 45° of the CIELAB hue, or neutral when the chroma is under 4. A theme that does not set a color or a syntax category that a measure needs fails the variety. The CIEDE2000 means and the color blindness simulations of these measures (Machado 2009) are information. Variety reads only the colors that each theme sets.

## Where the minimums come from

The contrast minimums 4.5, 7 and 3 are those of [WCAG 2.2](https://www.w3.org/TR/WCAG22/) (1.4.3, 1.4.6 and 1.4.11). The other minimums are rules of 365 Day & Night, ported with its audit. What its sources say about each of them, at the commit that the tests compare with ([`0db4fd4`](https://github.com/mickaellherminez/365-daynight-vscode-theme-ext/tree/0db4fd45e511c42f8e9bfc8bb3da5ba64f4cd3db)):

| Minimum | Origin |
| --- | --- |
| ΔE2000 of 7 between colors that must stay distinct | Chosen from measured values, on the 48 themes of 365 Day & Night 1.0.5, when the audit moved to several simulation models and to CIEDE2000 ([issue #96 of 365 Day & Night](https://github.com/mickaellherminez/365-daynight-vscode-theme-ext/issues/96); comment of [`MIN_DELTA_E_2000` in `audit.py`](https://github.com/mickaellherminez/365-daynight-vscode-theme-ext/blob/0db4fd45e511c42f8e9bfc8bb3da5ba64f4cd3db/scripts/themes/audit.py#L89-L92)): 4 of those themes passed at 7, and retouching only their syntax colors reached 13 to 14. Before, the audit asked for a CIE76 difference of 12 with Machado 2009 alone. An empirical rule, calibrated on the themes of one project, not the result of a perception study |
| Selection and current line visible: 1.35, 1.25, 1.2; occurrences border 2; 3 in high contrast (2 for the debug console) | Present since the first version of the audit of 365 Day & Night (October 2026). No written reason was found |
| Syntax and semantic colors on the selection: 3 (7 in high contrast) | No written reason was found. 3 is the WCAG minimum for non-text contrast, while these colors are text |
| ANSI `Black` and `BrightBlack`: 3 | No written reason was found. The sources explain only why black in a dark theme, and white in a light theme, are not checked: they are meant for the opposite background |
| Names of files that Git ignores, and names colored by Git on the selection of a list: 3 | For the selection, the sources say only that a selected file keeps the color of its Git state, which must stay visible. No written reason was found for the value: 3 is the WCAG minimum for non-text contrast, while these colors are text |
| Selected text of the debug console: 4.5, also in high contrast | A documented compromise: requiring 7:1 on the background and on a visible selection would make the info, warning and error colors almost black in High Contrast Light ([`audit.py`](https://github.com/mickaellherminez/365-daynight-vscode-theme-ext/blob/0db4fd45e511c42f8e9bfc8bb3da5ba64f4cd3db/scripts/themes/audit.py#L183-L186)) |
| Strict mode: status bar button distinct from the status bar text, CIE76 of 15 | No written reason was found. A rule of the status bar button of 365 Day & Night |
| Strict mode: variety thresholds (CIE76 8, 7, 25 and 18; 4 in high contrast) | Set from the draft palettes of 365 Day & Night: the syntax threshold went from 10 to 18, the closest pairs of the draft being at 18.5 ([`scripts/themes/README.md`](https://github.com/mickaellherminez/365-daynight-vscode-theme-ext/blob/0db4fd45e511c42f8e9bfc8bb3da5ba64f4cd3db/scripts/themes/README.md)). Empirical, and specific to the twelve months of each variant of that extension |
| Strict mode: at most 3 themes per hue family | A rule of the variety test of 365 Day & Night. No written reason was found |

A configuration can change the minimums 4.5, 7 and 3 (`text`, `enhancedText`, `nonText`): every check whose minimum has one of these values follows it, including the checks above whose minimum of 3 is a rule of the project rather than WCAG, such as a selection in high contrast, a syntax color on the selection or the name of a file that Git ignores.
