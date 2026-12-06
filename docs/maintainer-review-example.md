# Accessibility review: Oracle Dark

This review is designed to help the maintainers of this theme explore opportunities to improve accessibility while preserving the theme's visual identity.

It highlights what already works well, measured contrast results, color distinctions that may deserve attention, and the sources of the colors involved.

The findings are based on automated measurements and simulations. They are intended to support informed design decisions, not to judge the theme or certify its accessibility. They ask for no change.

- **Theme:** Oracle Dark, dark, in `dark.json`.
- **Extension:** `vscode-theme-audit.vscode-theme-audit-oracle 0.0.0`.
- **Source:** the theme file `dark.json`.
- **Audited with:** vscode-theme-audit `0.3.0` and the colors of VS Code `1.147.0`, in general mode, without configuration.

## At a glance

| Kind of result | Total | Of which |
| --- | ---: | --- |
| Contrast ratios | 254 | 231 at or above the applied minimum<br>15 below it<br>8 not measured: a color is not resolved within the scope of the audit |
| Styles (information) | 7 | 0 set by the theme<br>7 not set |
| Color pairs | 37 | 16 at or above 7 in every vision<br>21 below it in at least one |
| Pair × vision results | 148 | 64 at or above 7<br>84 below it |
| Syntax pairs under simulated achromatopsia (information) | 21 | 0 at or above 7<br>21 below it |

Contrast ratios by area:

| Area | At or above | Below | Below, ignored | Not measured |
| --- | ---: | ---: | ---: | ---: |
| Editor | 21 | 1 | 0 | 2 |
| Syntax | 28 | 0 | 0 | 0 |
| Terminal | 19 | 0 | 0 | 0 |
| Debug | 10 | 1 | 0 | 0 |
| Interface | 105 | 6 | 0 | 5 |
| Git | 25 | 4 | 0 | 0 |
| Tests | 7 | 0 | 0 | 0 |
| Chat | 7 | 3 | 0 | 1 |
| Notebooks | 9 | 0 | 0 | 0 |

## Where to start

None of the 15 contrast ratios below the applied minimum has two identical colors.

For the keys and rules that several results share, see [before changing a color](#before-changing).

## What already works well

- **Editor text:** 11.79:1, for a minimum of 4.5:1 (WCAG 1.4.3).
- **Terminal text:** 9.92:1, for a minimum of 4.5:1 (WCAG 1.4.3).
- **Cursor:** 7.23:1, for a minimum of 3:1 (WCAG 1.4.11).
- **Focus indicator:** 3.78:1, for a minimum of 3:1 (WCAG 1.4.11).
- **Syntax colors on the editor background:** all 14 contrast ratios reach their minimum. The lowest is 11.79:1, for a minimum of 4.5:1 (WCAG 1.4.3). All of them are measured with the text color, since no rule colors these scopes.
- **Diagnostic indicators and gutter changes:** all 5 pairs have a CIEDE2000 difference at or above 7, in normal vision and in each simulation. The smallest is 11.0.
- **Passed and failed tests:** their CIEDE2000 difference is at or above 7, in normal vision and in each simulation. The smallest is 8.0.
- **Git graph lines:** all 10 pairs have a CIEDE2000 difference at or above 7, in normal vision and in each simulation. The smallest is 11.6.
- **Complete areas:** every contrast ratio was measured and reaches its minimum in Syntax, Terminal, Tests and Notebooks.

These results reach the minimums applied by the audit. They do not mean that the theme conforms to WCAG as a whole.

## Contrast opportunities

15 of the 246 measured contrast ratios are below the applied minimum. They are grouped by where their two colors come from.

### Theme colors combined with defaults (12)

Both the theme and defaults contribute to these measures. For example, a theme color is shown with a default, or a default reads a theme color or is composed over one. A default can pass a theme color through unchanged.

| Check and measure | Text or element, then what is behind it |
| --- | --- |
| `Line numbers`<br>Editor: **4.32:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#858585` `editorLineNumber.foreground` (VS Code default)<br>`#1B2230` `editorGutter.background` (VS Code default, which reads `editor.background` (set by the theme)) |
| `Debug console: infoForeground selected`<br>Debug: **4.27:1**, minimum 4.5:1<br>WCAG 1.4.3<br>The standard output of a debugged program has this color too. | `#59A4F9` `debugConsole.infoForeground` (VS Code default, which reads `editorInfo.foreground` (VS Code default))<br>`#343C4D` `selection.background` (set by the theme), transparent (`#4C566A80`) over `#1B2230` (`panel.background`) |
| `activityBarBadge.foreground / activityBarBadge.background`<br>Interface: **2.08:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#FFFFFF` `activityBarBadge.foreground` (VS Code default)<br>`#8FBCBB` `activityBarBadge.background` (set by the theme) |
| `statusBarItem.remoteForeground / statusBarItem.remoteBackground`<br>Interface: **2.08:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#FFFFFF` `statusBarItem.remoteForeground` (VS Code default, which reads `activityBarBadge.foreground` (VS Code default))<br>`#8FBCBB` `statusBarItem.remoteBackground` (VS Code default, which reads `activityBarBadge.background` (set by the theme)) |
| `titleBar.inactiveForeground / titleBar.inactiveBackground`<br>Interface: **3.92:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#8D8E90` `titleBar.inactiveForeground` (VS Code default, which reads `titleBar.activeForeground` (VS Code default)), transparent (`#CCCCCC99`) over `#2F3237` (`titleBar.inactiveBackground`)<br>`#2F3237` `titleBar.inactiveBackground` (VS Code default, which reads `titleBar.activeBackground` (VS Code default)), transparent (`#3C3C3C99`) over `#1B2230` (`editor.background`) |
| `input.placeholderForeground / input.background`<br>Interface: **3.24:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#7B7F86` `input.placeholderForeground` (VS Code default, which reads `foreground` (VS Code default)), transparent (`#CCCCCC80`) over `#2A3140` (`input.background`)<br>`#2A3140` `input.background` (set by `dark-base.json`, which the theme includes) |
| `gitDecoration.deletedResourceForeground / sideBar.background`<br>Git: **3.76:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#C74E39` `gitDecoration.deletedResourceForeground` (VS Code default)<br>`#151B26` `sideBar.background` (set by `dark-base.json`, which the theme includes) |
| `Inline chat: placeholder`<br>Chat: **3.24:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#7B7F86` `inlineChatInput.placeholderForeground` (VS Code default, which reads `input.placeholderForeground` (VS Code default, which reads `foreground` (VS Code default))), transparent (`#CCCCCC80`) over `#2A3140` (`inlineChatInput.background`)<br>`#2A3140` `inlineChatInput.background` (VS Code default, which reads `input.background` (set by `dark-base.json`, which the theme includes)) |
| `Git graph: line 3`<br>Git: **2.85:1**, minimum 3:1<br>WCAG 1.4.11 | `#994F00` `scmGraph.foreground3` (VS Code default)<br>`#151B26` `sideBar.background` (set by `dark-base.json`, which the theme includes) |
| `Git graph: scmGraph.historyItemHoverDeletionsForeground / hover`<br>Git: **3.14:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#C74E39` `scmGraph.historyItemHoverDeletionsForeground` (VS Code default)<br>`#232A38` `editorHoverWidget.background` (VS Code default, which reads `editorWidget.background` (set by `dark-base.json`, which the theme includes)) |
| `Agent sessions: placeholder`<br>Chat: **3.24:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#7B7F86` `agentsChatInput.placeholderForeground` (VS Code default, which reads `input.placeholderForeground` (VS Code default, which reads `foreground` (VS Code default))), transparent (`#CCCCCC80`) over `#2A3140` (`agentsChatInput.background`)<br>`#2A3140` `agentsChatInput.background` (VS Code default, which reads `input.background` (set by `dark-base.json`, which the theme includes)) |
| `Agent sessions: badges`<br>Chat: **2.08:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#FFFFFF` `agentsBadge.foreground` (VS Code default, which reads `activityBarBadge.foreground` (VS Code default))<br>`#8FBCBB` `agentsBadge.background` (VS Code default, which reads `activityBarBadge.background` (set by the theme)) |

**Suggested next step:** check whether each default suits the theme color that it is shown with. A value in the `colors` of the theme would be used instead of a default.

### Default-provided colors (3)

The theme defines neither color: defaults of VS Code, or of the extension, provide both. These measures describe what VS Code shows with the theme.

| Check and measure | Text or element, then what is behind it |
| --- | --- |
| `statusBar.debuggingForeground / statusBar.debuggingBackground`<br>Interface: **3.81:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#FFFFFF` `statusBar.debuggingForeground` (VS Code default, which reads `statusBar.foreground` (VS Code default))<br>`#CC6633` `statusBar.debuggingBackground` (VS Code default) |
| `gitDecoration.deletedResourceForeground / list.inactiveSelectionBackground`<br>Git: **2.58:1**, minimum 3:1<br>project rule | `#C74E39` `gitDecoration.deletedResourceForeground` (VS Code default)<br>`#37373D` `list.inactiveSelectionBackground` (VS Code default) |
| `Command center: text`<br>Interface: **3.55:1**, minimum 4.5:1<br>WCAG 1.4.3 | `#929292` `commandCenter.foreground` (VS Code default, which reads `titleBar.activeForeground` (VS Code default)), `#CCCCCC` drawn by VS Code at 60% over `#3C3C3C` (`titleBar.activeBackground`)<br>`#3C3C3C` `titleBar.activeBackground` (VS Code default) |

**Suggested next step:** decide whether the theme is meant to cover these parts of the interface. A value in the `colors` of the theme would be used instead of a default.

<a id="before-changing"></a>

### Before changing a color

Several of these measures use the same key or rule. Changing it may affect all of them, as well as every other place that uses it, and may not be enough for any of them.

- `activityBarBadge.foreground` (VS Code default): text or element in 3 measures (2 of them through another key).
- `activityBarBadge.background` (set by the theme): background in 3 measures (2 of them through another key).
- `titleBar.activeForeground` (VS Code default): text or element in 2 measures (always through another key).
- `titleBar.activeBackground` (VS Code default): background in 2 measures (1 of them through another key).
- `foreground` (VS Code default): text or element in 3 measures (always through another key).
- `input.background` (set by `dark-base.json`, which the theme includes): background in 3 measures (2 of them through another key).
- `gitDecoration.deletedResourceForeground` (VS Code default): text or element in 2 measures.
- `sideBar.background` (set by `dark-base.json`, which the theme includes): background in 2 measures.

**Suggested next step:** before changing a shared key or rule, look at the other places that use it. Then check the result in VS Code, in each state of the interface concerned.

## Color distinction observations

The audit compares 37 pairs of colors, and applies a minimum CIEDE2000 difference of 7. This threshold is defined by this project: WCAG does not require syntax colors to differ from each other. A simulation is a calculation: it does not show that a person confuses two colors.

| Vision | Simulation models compared | Measured pairs | At or above 7 | Below | Below, ignored |
| --- | --- | ---: | ---: | ---: | ---: |
| Normal vision | none | 37 | 16 | 21 | 0 |
| Protanopia, simulated | Machado 2009, Brettel 1997, Viénot 1999 | 37 | 16 | 21 | 0 |
| Deuteranopia, simulated | Machado 2009, Brettel 1997, Viénot 1999 | 37 | 16 | 21 | 0 |
| Tritanopia, simulated | Brettel 1997 | 37 | 16 | 21 | 0 |

21 pairs are below 7 in at least one vision.

- **keyword, function, string, number, class, comment and variable** have the same color, `#D8DEE9`, for conditional keywords, function declarations, string literals, number literals, class declarations, line comments and variable references in TypeScript: no rule colors them in any of the contexts measured, so VS Code uses the text color, `editor.foreground` (set by the theme). Their difference is 0 in normal vision and in each simulation, for these 21 pairs: `keyword / function`, `keyword / string`, `keyword / number`, `keyword / class`, `keyword / comment`, `keyword / variable`, `function / string`, `function / number`, `function / class`, `function / comment`, `function / variable`, `string / number`, `string / class`, `string / comment`, `string / variable`, `number / class`, `number / comment`, `number / variable`, `class / comment`, `class / variable`, `comment / variable`.

**Suggested next step:** decide which of these color distinctions matter for the design. Where one does, check whether something else already conveys the same information, such as a style, an icon, a position or the syntax itself, and look at the result in VS Code.

## Additional observations

- **Styles not set by the theme (7):** `Style (WCAG 1.4.1): comment in italic`, `Style (WCAG 1.4.1): invalid code underlined`, `Style (WCAG 1.4.1): deprecated code struck through`, `Style (WCAG 1.4.1): link underlined`, `Style (WCAG 1.4.1): Markdown heading in bold`, `Style (WCAG 1.4.1): Markdown bold in bold`, `Style (WCAG 1.4.1): Markdown italic in italic`. WCAG 1.4.1 asks that color is not the only way to convey information. It requires none of these styles: the syntax, or VS Code itself, may already convey it. This is information only.
- **Colors not resolved within the scope of the audit (8):** `Find: border of the current match`, `Occurrences: border`, `sideBar.foreground / sideBar.background`, `list.inactiveSelectionForeground / list.inactiveSelectionBackground`, `list.hoverForeground / list.hoverBackground`, `sideBarSectionHeader.foreground / sideBar.background`, `inputValidation.errorForeground / inputValidation.errorBackground`, `Agent sessions: panel text`. Neither the theme, nor VS Code defaults, nor the extension provide them, but a view may choose a color in its own code. This is information only.
- **Syntax color distinctions below 7 under simulated achromatopsia (21):** `keyword / function` 0.0, `keyword / string` 0.0, `keyword / number` 0.0, `keyword / class` 0.0, `keyword / comment` 0.0, `keyword / variable` 0.0, `function / string` 0.0, `function / number` 0.0, `function / class` 0.0, `function / comment` 0.0, `function / variable` 0.0, `string / number` 0.0, `string / class` 0.0, `string / comment` 0.0, `string / variable` 0.0, `number / class` 0.0, `number / comment` 0.0, `number / variable` 0.0, `class / comment` 0.0, `class / variable` 0.0, `comment / variable` 0.0. Only lightness is compared, which approximates vision without color. This is information only.

## Understanding the findings

- **A measure** is a calculation on two colors: a WCAG 2 contrast ratio, from 1:1 to 21:1, or a color difference. It does not depend on the minimum that it is compared with.
- **A WCAG reference** is the success criterion whose value the audit uses: 4.5:1 for text (1.4.3, level AA), 3:1 for indicators, borders, icons and lines (1.4.11, level AA), 7:1 for enhanced contrast (1.4.6, level AAA). Whether each criterion applies to each part of VS Code was not studied: a measure below one of these values does not establish non-conformance with WCAG.
- **Project-defined thresholds** are not WCAG requirements. Applying 7:1 to the text of high contrast themes is a project choice. The minimums for selections and the CIEDE2000 difference of 7 are project rules, and for some of them, [no written reason was found](https://github.com/mickaellherminez/vscode-theme-audit/blob/v0.3.0/docs/checks.md#where-the-minimums-come-from).
- **A strict mode rule** comes from 365 Day & Night, the themes that this audit was first written for. Strict mode expects more than general mode, including things that only these themes need.
- **A configured value** replaces a minimum of the audit in this review. It does not change the measure, and the minimum of the audit is shown next to it.
- **Information** never counts in the technical result.

The minimums used in the contrast opportunities, before the configuration:

- **4.5:** WCAG 1.4.3 Contrast (Minimum), level AA: text.
- **3:** project rule: a selected file keeps the color of its Git state, which must stay visible on the selection. No written reason was found for this value.
- **3:** WCAG 1.4.11 Non-text Contrast, level AA: indicator, border, icon or line.

Where their colors come from, and what it means for a change:

- **Set by the theme:** the value is in the theme file, or in a file that it includes.
- **VS Code default, or extension default:** the theme leaves this key out. A value in its `colors` would be used instead of the default.
- **Default that reads other keys:** it may change when they do, but not every key that it reads necessarily counts. A value for the key itself would be used instead.
- **Transparent:** the color measured also depends on the color under it.
- **Drawn by VS Code at a percentage:** VS Code itself makes this text partly transparent, whatever the theme. The color measured also depends on the color under it, and it has less contrast than the one of the theme.

## Methodology and limitations

- **Colors** are resolved statically, from the theme files, following how VS Code `1.147.0` (commit `8a14f0cc1b`) reads them, with its defaults and those of the extension. Another version may have other defaults.
- **The interface** is measured as VS Code `1.147.0` shows it by default: with its Modern UI (`workbench.experimental.modernUI`), its default tab style and its AI features. The classic layout uses other keys for the tabs, the panel and section titles, the Activity Bar, the unstyled text of the debug console and the background of the Command Center. The Command Center also changes without the AI features. This review does not measure these other displays.
- **Transparent colors** are composed over the background chosen by each check. This can be an approximation: transparent status bar item backgrounds are composed over `editor.background`, rather than the status bar. A highlighted line, a selection or a moved view can put another color behind them.
- **Syntax colors** of keywords, functions, classes, variables, strings, numbers and comments are measured in TypeScript, JavaScript, Python, Rust and Go, with the scopes that VS Code `1.147.0` gives to common code: control and declaration keywords, function declarations and calls, class declarations and type references, declarations of variables, constants and parameters, variable references, string and number literals, and line comments. Each contrast is that of the weakest of these contexts. Two categories are compared within one language, on their main role: control keywords, function and class declarations, variable references, literals and line comments. Python variables passed as arguments of a call have other scopes, which the measure of Python variables does not cover. Operators, punctuation, tags, attributes, regular expressions, JSON keys and invalid code have one representative scope each. Real code has more scopes, and other grammars give other ones.
- **Semantic colors** are measured for TypeScript and JavaScript only, merged over TextMate as VS Code does when the theme enables them. Extensions for other languages, such as Python, Rust or Go, can add semantic colors, which this review does not measure. Before the language server answers, or when the user turns them off, VS Code shows the TextMate colors. Each rule of `semanticTokenColors` is also measured on its own.
- **Find matches** have the text color that the theme gives them: `editor.findMatchForeground` for the current one, and `editor.findMatchHighlightForeground` for the others. Without it, VS Code keeps the syntax colors there, and only the text color of the editor is measured, not each syntax color.
- **Terminal text** is measured after the minimum contrast of VS Code (4.5 by default), also when it is selected. VS Code makes this correction, not the theme: the color of the theme can have less contrast than the one measured.
- **Color vision** is simulated with models of dichromacy, the complete forms of color blindness. The models disagree with one another, and the smallest difference counts. The partial forms, which are more common, are not evaluated.
- **Project-defined thresholds** are practical. The CIEDE2000 difference of 7 was chosen from measures on one family of themes, not from a perception study. See [where the minimums come from](https://github.com/mickaellherminez/vscode-theme-audit/blob/v0.3.0/docs/checks.md#where-the-minimums-come-from).
- **Not covered:** testing with people, actual rendering, fonts and antialiasing, user settings, other extensions, and anything that the extension changes when it runs.

## Technical audit result

The result that the same audit gives to a program, such as a CI job. It counts the results that block under the current policy: those below their applied minimum. Exceptions of the configuration and information do not count. It is not a verdict on the quality of the theme.

- **Status:** FAIL, exit code 1, the same for every profile.
- **Themes:** 1, 1 with failures, 0 that cannot be read.
- **Failures:** 99: 15 failed checks, 84 pair–vision results under the minimum.

## How to reproduce this review

```sh
npx vscode-theme-audit@0.3.0 path/to/dark.json --profile maintainer > review.md
npx vscode-theme-audit@0.3.0 path/to/dark.json --json > audit.json  # every measure, for a program
```

- The commands are written for a POSIX shell, such as bash or zsh. Quotes and redirections can differ in another one, such as PowerShell or cmd.exe. Replace `path/to` with the folder of the files.
- `dark.json`: no fingerprint, because the hash of this file would not cover the files that it includes, or its extension. The same files are needed for the same review.
- In the JSON report, the last digits of the measures can differ between versions of Node.js and between systems.
