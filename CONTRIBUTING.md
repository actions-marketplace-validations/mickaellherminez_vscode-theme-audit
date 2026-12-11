# Contributing

## Setup

Node.js 22.18 or later runs the TypeScript files directly, by removing the types: no build is needed to run the tests or the command. Only syntax that can be removed this way is allowed (no `enum`, no `namespace`), and imports between source files use the `.ts` extension. The build rewrites them to `.js`.

```sh
npm ci
node src/cli.ts --help   # run the command from the sources
```

## Measuring tools

`src/color.ts`, `src/simulation.ts` and `src/difference.ts` are ported from [`colorlib.py`](https://github.com/mickaellherminez/365-daynight-vscode-theme-ext/blob/main/scripts/themes/colorlib.py) of 365 Day & Night, and must give the same results. Where Python rounds, they round like Python: a value exactly halfway goes to the even neighbor (`roundHalfEven`).

`test/color.test.ts` checks them against published data, and `test/python-parity.test.ts` against the results of `colorlib.py`. The data and their sources are described in [test/data/README.md](test/data/README.md). After a change of `colorlib.py`, rebuild its reference file from a clone of 365 Day & Night:

```sh
python3 -I test/data/colorlib_reference.py ../365-daynight-vscode-theme-ext > test/data/colorlib-reference.json
```

## Reading a theme

`src/theme.ts` follows how VS Code loads a color theme: `_loadColorTheme` in [`colorThemeData.ts`](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/services/themes/common/colorThemeData.ts) and `convertSettings` in [`themeCompatibility.ts`](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/services/themes/common/themeCompatibility.ts), as of VS Code 1.147.0 (commit `8a14f0cc1b`, November 18, 2026). When VS Code changes them, update the code, its comments and `test/theme.test.ts`.

What VS Code does, and the package with it:

- JSON with comments and trailing commas is accepted; any other syntax error refuses the theme.
- An `include` is read first. The theme then replaces its colors and adds its TextMate rules after the included ones. `"default"` removes an included color.
- A color without `#`, or with a length other than 3, 4, 6 or 8 digits, is shown in red (`#FF0000`); an empty string too. A character that is not a hexadecimal digit counts as 0. A value that is not a string is ignored. The package gives a warning for each case.
- A file with a `settings` array uses the old format: its rules without scope set some workbench colors, and the rest of the file is ignored.
- In an extension, a theme without `uiTheme` is dark (`vs-dark`), and a theme without `label` takes its file name.

Where the package departs from VS Code, so that the audit gives the same result on every system:

- A theme file or an `include` whose path differs from the file name only by case (`theme.json` for `Theme.json`) is found by VS Code on macOS and Windows, where file names usually ignore case, but not on Linux. The package reads it on every system, with a warning. Bearded Theme 10.1.0, in the corpus, has one. A folder that exists without being listed, such as a short 8.3 name on Windows (`RUNNER~1` for `runneradmin`), is kept as written, and the names after it are still checked.

## Packaged extensions and Open VSX

`src/vsix.ts` extracts a `.vsix` as VS Code installs it (`extract()` of [`zip.ts`](https://github.com/microsoft/vscode/blob/main/src/vs/base/node/zip.ts), 1.147.0): with [yauzl](https://github.com/thejoshwolfe/yauzl), the zip library of VS Code, a dependency of the package, only the entries under `extension`, without this prefix. A `.vsix` can come from anywhere, so the extraction refuses an entry outside the target folder (yauzl refuses absolute names and `..` too), more than 10,000 entries, more than 200 MB of extracted files (`VSIX_LIMITS`), and a file larger than its declared size.

`src/open-vsx.ts` downloads an extension through the public API of [Open VSX](https://open-vsx.org/): `GET /api/{namespace}/{name}[/{version}]` gives the version, the address of the `.vsix` and that of its SHA-256, which the download must match. The id is checked before any request. It is the only code of the package that uses the network, and the tests replace `fetch` with a stand-in (`test/open-vsx.test.ts`); the corpus test downloads one extension for real.

`auditInputs()` in `src/report.ts` extracts each `.vsix` and Open VSX id into a temporary folder, audits it with the rest, and deletes the folder, even after an error. The report names these themes by the `.vsix` or the id, then their path inside the extension. The Visual Studio Marketplace is not supported: its download API is not documented ([#16](https://github.com/mickaellherminez/vscode-theme-audit/issues/16)).

`test/vsix.test.ts` writes its `.vsix` files with a small zip writer (`test/zip.ts`), valid or broken. The corpus test audits each `.vsix` of the corpus directly too, and checks that it gives the same themes and warnings as the extracted folder.

## Configuration

`src/config.ts` reads `.vscode-theme-audit.json` (or the file of `--config`), checks it with the same rules as [`schema/config-v1.schema.json`](schema/config-v1.schema.json), and applies it to the audit of each theme (`applyConfig()`): the four thresholds replace the minimums 4.5, 7 and 3 of the checks and the CIEDE2000 minimum of the pairs, and each exception gives an `ignored` field, its reason, to the checks and pairs it names. `isFailure()` never counts an ignored check. `auditEntries()` in `src/report.ts` finds the file of each input, reads it once, warns about a lowered threshold, and at the end about each exception that named nothing or only checks that pass.

`test/config.test.ts` checks every rule on a copy of `test/data/oracle-extension`, and that the package and the schema refuse the same invalid files. When a field is added to the configuration, add it to the schema, to `loadConfig()` and to that test in the same pull request. Version 1 of the configuration can gain optional fields; removing one or changing its meaning means a new schema file, `config-v2.schema.json`.

## Token colors

VS Code does not choose the color of a token itself: it gives the TextMate rules of the theme to [vscode-textmate](https://github.com/microsoft/vscode-textmate), which colors the code. `src/textmate.ts` ports how vscode-textmate matches a scope (`src/theme.ts`, commit `98cc6331dc`), with its tests in `test/textmate.test.ts`. `src/tokens.ts` adds what VS Code does before (`tokenColors` in `colorThemeData.ts`): a first rule with the editor colors, or their defaults; rules without scope left out; colors written in full and in uppercase; colors for log files when the theme sets none.

`test/textmate-oracle.test.ts` compares the port with vscode-textmate itself, a development dependency, on themes and scope paths generated at random with a fixed seed. vscode-textmate does not export its theme: a grammar with one pattern gives each scope path to its tokenizer, and the style is read back from the token metadata. If you change `src/textmate.ts`, this test must still pass.

The oracle is the vscode-textmate that the pinned release of VS Code locks in its `pnpm-lock.yaml`: 9.3.2 for VS Code 1.147.0. `package.json` asks for this exact version and Dependabot ignores it (`.github/dependabot.yml`): a newer vscode-textmate could match scopes differently before VS Code uses it, and the oracle would then pull the port away from what VS Code shows. The test `the oracle is the vscode-textmate of the pinned release of VS Code` fails when the VS Code reference, `package.json` or the installed version no longer agree: it moves with the VS Code reference (see the steps below the default colors). To go back to a version range, remove the line `dependency-name: vscode-textmate` from `.github/dependabot.yml`, write `^9.3.2` in `package.json`, run `npm install` and remove the test; the oracle then follows the newest vscode-textmate, whether or not VS Code uses it.

## Semantic tokens

In many languages, a language server classifies names (a read-only `variable`, a `parameter`...) and VS Code styles them over the TextMate colors, when the theme sets `"semanticHighlighting": true`. `src/semantic.ts` ports how VS Code finds that style (`getTokenStyle` in `colorThemeData.ts`, `tokenClassificationRegistry.ts`):

1. Each rule of `semanticTokenColors` that matches the token gets a score: 100 for its type (minus 1 per super type level), 100 per modifier, 10 for a language. For each property (color, bold, italic, underline, strikethrough), the best score wins, and the last rule wins a tie.
2. For the properties still unset, VS Code probes TextMate scopes, such as `variable.other.constant` for `variable.readonly`, with the scope selectors of `textMateScopeMatcher.ts`. The built-in JavaScript and TypeScript extensions add their own scopes for their languages.
3. A property that is still unset keeps the TextMate style of the token: `withSemantic()` combines both.

`test/semantic.test.ts` starts with the tests of VS Code (`tokenStyleResolving.test.ts`). The `semanticTokenScopes` and token types of other extensions, and the user setting `editor.semanticTokenColorCustomizations`, are not read.

### Checked in the editor of VS Code

The tests above compare the ports with vscode-textmate and with the tests of VS Code. `scripts/vscode-inspect.ts` checks the whole chain in the editor itself: the grammars of VS Code, the semantic tokens of its TypeScript server, and the themes as VS Code loads them. It starts VS Code as `scripts/vscode-oracle.ts` does (`scripts/vscode-run.ts`: a temporary profile, deleted at the end, and extension copies without their code), opens the samples of [`test/data/inspect/`](test/data/inspect/) (TypeScript, Python, JSON with comments and Markdown), and opens the widget of **Developer: Inspect Editor Tokens and Scopes**. It then clicks the start of each word, and of each other run of characters, and checks in the status bar that the cursor is there. For each place, it records the TextMate scopes and the semantic token type and modifiers that the widget shows, the color of the widget, and the color and font style of the text on screen.

A file can be longer than the window: the script starts at its first line and reads one page after the other. It compares each line with the file, and stops if one is missing or differs, so a record cannot miss tokens silently. A line must not be wider than the window. The record is written before VS Code stops: if the temporary folder cannot be deleted afterwards, the script gives its path, to delete it by hand, and the record stays.

```sh
# macOS, with VS Code in /Applications; elsewhere, give the executable with --code. The window must stay open,
# without clicks, until the script ends (about 2 minutes per theme).
npm run corpus
mkdir -p ../vti && for id in zhuangtongfa.material-theme sdras.night-owl Catppuccin.catppuccin-vsc enkia.tokyo-night GitHub.github-vscode-theme; do
  mkdir -p ../vti/$id && unzip -qo .cache/corpus/$id-*.vsix 'extension/*' -d ../vti/$id; done
node scripts/vscode-inspect.ts --work ../vti/tmp \
  --theme 'One Dark Pro' --theme 'Night Owl' --theme 'Catppuccin Latte' --theme 'Tokyo Night Light' --theme 'GitHub Dark High Contrast' \
  test/data/vscode-inspect.json test/data/inspect ../vti/*/extension
```

`test/corpus/inspect.test.ts`, part of `npm run test:corpus`, gives these scopes and semantic tokens to the package (`TokenColors`, `SemanticTokenColors`, `withSemantic`) and checks that it finds the same color, bold, italic, underline and strikethrough. The five themes cover a dark theme with semantic rules (One Dark Pro), a dark theme without semantic highlighting (Night Owl), a light theme with semantic rules (Catppuccin Latte), a light theme whose semantic rules are off because it does not enable semantic highlighting (Tokyo Night Light), and a high contrast theme with semantic highlighting but no rules, where VS Code probes TextMate scopes (GitHub Dark High Contrast). The record gives each distinct token once per theme.

On November 22, 2026, with VS Code 1.147.0 on macOS: 2,921 places in the five themes, 1,556 distinct tokens, 0 difference. On 20 of these places, the semantic token changes the TextMate style, and the package finds it too.

The script turns off what VS Code draws over the token colors, so that the text shows the token style alone: bracket pair colors, faded unused code, struck through deprecated code, inlay hints, links and the other settings written in the record. With the default settings, they change some tokens on screen, over the token colors that the audit measures. What this check does not cover:

- the package does not tokenize code: the scopes come from the grammars of VS Code, and the check shows that, given these scopes, the package finds the style of VS Code;
- only the TypeScript server gives semantic tokens here: Python, JSON and Markdown have none without other extensions;
- the record comes from the version of VS Code that ran the script, which must be the pinned release (the test checks it). To record again after a change of the pinned release, run the script, read the diff of `test/data/vscode-inspect.json`, and run `npm run test:corpus`. To go back, check out the previous file from git.

### Syntax contexts

`src/contexts.ts` is the table of the syntax contexts: for each category of code, each role (a declaration, a call...) and each of five languages, the TextMate scopes and the semantic token that VS Code gives. [docs/syntax-contexts.md](docs/syntax-contexts.md) shows it and says what each role is. In general mode, `syntaxColors()` in `src/audit.ts` gives each context its color, with `traceStyle()` on its whole stack, then its semantic color when the theme enables them; `checks()` keeps the weakest context of each category, and `contextPairs()` compares the main roles within one language. `src/index.ts` exports the table as `SYNTAX_CONTEXTS`, with `MAIN_ROLES`. Strict mode keeps one scope for each category (`TOKEN_PROBES`), which the API still exports ([#68](https://github.com/mickaellherminez/vscode-theme-audit/issues/68), [#75](https://github.com/mickaellherminez/vscode-theme-audit/issues/75)).

No stack of scopes is written by hand:

1. `test/data/inspect/contexts/` has one sample of common code for each language.
2. `test/data/vscode-contexts.json` is what VS Code 1.147.0 showed on these samples, with the five themes above. `scripts/vscode-inspect.ts` writes it with the option `--places`, which adds every place read to the distinct tokens. The script only opens the files of the samples folder itself, so this folder does not change the record of `test/data/inspect/`.
3. `CONTEXT_PLACES`, in `test/contexts.ts`, names the words of the samples to keep, by category and role.
4. `scripts/contexts.ts` copies the scopes and the semantic tokens of these words from the record to `src/contexts.ts` and `docs/syntax-contexts.md`. Do not edit these two files by hand.

```sh
# With the extensions of ../vti, extracted as above. About 2 minutes per theme, with the window open and without clicks.
node scripts/vscode-inspect.ts --places --work ../vti/tmp \
  --theme 'One Dark Pro' --theme 'Night Owl' --theme 'Catppuccin Latte' --theme 'Tokyo Night Light' --theme 'GitHub Dark High Contrast' \
  test/data/vscode-contexts.json test/data/inspect/contexts ../vti/*/extension
node scripts/contexts.ts
```

`test/contexts.test.ts` checks that the record has every word of the samples, that both files are what the script writes, that each context is at its places in the record whatever the theme, and that the seven categories have their roles in the five languages. `test/corpus/inspect.test.ts` gives every scope and semantic token of the record to the package, and checks that it finds the color and the font style of VS Code. On December 5, 2026, with VS Code 1.147.0 on macOS: 4,346 places, 2,015 distinct tokens, 0 difference.

**The check samples.** The table only says what VS Code gives to the code of its own samples. Five other samples, in `test/data/inspect/check/`, say how well it stands for other code:

- They were written after the commit that froze the table, so that no context is chosen to suit them.
- `test/data/contexts-check.txt` says what each of their words is: a category and a role, or why it is left out. It was written by hand, with the rules of `docs/syntax-contexts.md`, before VS Code showed the samples. A test refuses a word without a label.
- `test/data/vscode-contexts-check.json` is what VS Code showed on them, with the same command as above, for `test/data/vscode-contexts-check.json test/data/inspect/check`. On December 5, 2026: 11,109 places, 3,928 distinct tokens, 0 difference.
- `test/data/contexts-check.json` compares each word that has a category with the contexts of the same category, role and language, in the 178 themes of the corpus: 95.7% of the comparisons give the same color. It also has each exception. `REASONS`, in `test/contexts.ts`, says why each one exists, and a test refuses an exception without a reason. `test/corpus/contexts.test.ts` computes the whole file again.

```sh
npm run corpus
node scripts/contexts.ts --check   # also writes test/data/contexts-check.json again
```

95.7% is a measure, not a target. Do not change the table to remove an exception of these samples: they would no longer check it. If the table must change for another reason after they were seen, write new samples after the change, with other code, and replace these.

To change the table, change its samples or `CONTEXT_PLACES`, record again if a sample changed, run `node scripts/contexts.ts --check`, and read the diff of the files that it writes. To go back, check out `src/contexts.ts`, `docs/syntax-contexts.md`, `test/contexts.ts`, `test/data/inspect/`, and the files `vscode-contexts*.json` and `contexts-check.*` of `test/data/` from git, together.

## Default colors

A theme almost never sets all the workbench colors. For a key it leaves out, VS Code shows the default that the key was registered with (`registerColor` in its sources): one value per theme type (light, dark, high contrast dark, high contrast light), which is a color, the id of another color, a transform of other colors (`transparent`, `darken`, `oneOf`...), or nothing. `src/colors.ts` ports how VS Code resolves them: `Color` of `color.ts`, `resolveColorValue` and `executeTransform` of `colorUtils.ts`, `getColor` and `defines` of `colorThemeData.ts`, and the `contributes.colors` of an extension (`colorExtensionPoint.ts`).

The defaults themselves are data, in `src/vscode-colors.ts`, generated by `scripts/vscode-colors.ts` from the sources of a pinned release of VS Code: 1.147.0 (commit `8a14f0cc1b`, November 18, 2026). The other ported files of this package follow the same release. Do not edit this file by hand. To generate it again, from a partial clone of VS Code next to this repository (about 260 MB):

```sh
git init ../vscode && cd ../vscode
git remote add origin https://github.com/microsoft/vscode.git
git sparse-checkout set --no-cone '/src/vs/**/*.ts' '/extensions/*/package.json' '/package.json'
git fetch --depth 1 --filter=blob:none origin tag 1.147.0
git checkout 1.147.0
cd -
node scripts/vscode-colors.ts ../vscode   # writes src/vscode-colors.ts, then prints a summary
```

The script:

- follows the static imports of the desktop workbench from `src/vs/workbench/workbench.desktop.main.ts`, in the order the modules run, and leaves out an import that only brings types, as the TypeScript compiler does. A file that registers colors but that the workbench does not load (today, two files of the Agents window in `src/vs/sessions/`) is listed in the summary;
- evaluates each call of `registerColor` in these modules, including the calls inside `for ... in` and `for ... of` loops (the ANSI colors of the terminal), and the colors written as `Color` objects. It stops with an error, and the line, on any code it cannot evaluate, rather than guess;
- adds the colors that the built-in extensions contribute in their `package.json` (today, the `gitDecoration.*` colors of Git), with the rules of VS Code: the high contrast defaults fall back to the dark and light ones;
- writes the version and the commit of VS Code in `VSCODE_SOURCE`, which the audit can report.

To move to another release of VS Code: check it out, run the script, read the diff of `src/vscode-colors.ts`, update the version in the test `the defaults come from the pinned release of VS Code`, in this file and in the comments of the ported files (after checking that those files did not change), and run `npm run check`. Move vscode-textmate in the same change: read its version in the `pnpm-lock.yaml` of the new release, compare `src/theme.ts` of vscode-textmate between the old and the new version and port the changes to `src/textmate.ts`, then set the new version in `package.json` (exact, with `npm install --save-exact --save-dev vscode-textmate@<version>`) and in `PINNED` of `test/textmate-oracle.test.ts`, and run the oracle test. To go back, check out the previous `src/vscode-colors.ts` from git, or run the script again on the previous release.

### Checked against VS Code itself

`scripts/vscode-oracle.ts` records the colors that a real VS Code shows: for every registered color, the workbench writes a CSS variable `--vscode-<id>` with `theme.getColor(id, true)`, the same function. The script starts VS Code with a temporary profile (deleted at the end), loads the given extensions from copies without their code, selects each theme through the settings of that profile, and reads the variables through the remote debugging port of the window.

```sh
# macOS, with VS Code in /Applications; elsewhere, give the executable with --code
node scripts/vscode-oracle.ts --keys test/data/oracle-keys.txt test/data/vscode-oracle.json test/data/oracle-extension
```

The test `the colors that VS Code shows for the test themes` compares the package with this record: four themes of `test/data/oracle-extension`, one per theme type, and the 251 keys of `test/data/oracle-keys.txt`. The record comes from the version of VS Code that ran the script (it is written in the file), so the keys must have the same defaults in that version and in the pinned release: when you record again, check that the test still passes, and remove from the list a key whose default changed between the two. Without `--keys`, the script records every variable, to compare a larger set of themes. On November 21, 2026, the 178 themes of 20 of the most downloaded theme extensions on Open VSX and the 48 themes of 365 Day & Night gave 0 difference with VS Code 1.146.0 on 226,726 colors, with the defaults of that version.

What this does not cover: some views of VS Code choose another color in their own code when a key has no color, such as the terminal, which uses the background of the panel when `terminal.background` has none. The package gives the color of the key, as the theme and the defaults set it.

The code ported from Microsoft keeps its MIT license notice: see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## What the audit checks

`src/audit.ts` ports the checks of [`audit.py`](https://github.com/mickaellherminez/365-daynight-vscode-theme-ext/blob/main/scripts/themes/audit.py) and [`variety.py`](https://github.com/mickaellherminez/365-daynight-vscode-theme-ext/blob/main/scripts/themes/variety.py) of 365 Day & Night. `auditTheme()` checks one theme, `auditVariety()` compares the themes of one type in an extension. Every check, with its keys and its minimum, is listed for users in [docs/checks.md](docs/checks.md): a check added, removed or changed updates that page in the same pull request.

| Check | What it measures | Why |
| --- | --- | --- |
| Contrast | The WCAG 2 contrast ratio of a text color on its background: the editor and its selections, find matches, line numbers, the terminal and its ANSI colors, the debug console, the side bar, lists, tabs, the status bar, buttons, inputs, widgets, notifications, menus, Git decorations, chat, testing, notebooks, merge editor, symbols, Git graph, command center, agent sessions, each syntax category and each semantic rule, on the background and on the selection. A transparent color is composed on what is under it | [WCAG 2.2](https://www.w3.org/TR/WCAG22/#contrast-minimum): 4.5:1 for text (AA), 3:1 for indicators, borders and icons. In high contrast themes, text needs 7:1 (AAA), and in strict mode the main text too (editor, terminal, side bar, notebook cells) |
| Visible selection | The contrast between a selection, or the current line, and the background | Lower minimums (1.2 to 1.35; 2 or 3 in high contrast): project rules, to see where the selection is |
| Styles (WCAG 1.4.1) | Comments in italics, invalid code underlined, deprecated code struck through (TextMate, and the semantic rule `*.deprecated`), links underlined, Markdown headings and bold in bold, Markdown italics in italics | [WCAG 1.4.1, use of color](https://www.w3.org/TR/WCAG22/#use-of-color): this information must not rely on color alone. A failure in strict mode only; otherwise information, since the syntax also shows these tokens (`//`, `#`...) and VS Code itself strikes through deprecated code and underlines errors (`editor.showDeprecated`, diagnostics) |
| Color blindness | The CIEDE2000 difference between colors that must stay distinct: keyword, function, string, number, class, comment and variable; error, warning and info; added, modified and deleted; passed and failed tests; the 5 lines of the Git graph. In normal vision, and with every model of each deficiency (Machado 2009, Brettel 1997, Viénot 1999 for protanopia and deuteranopia, Brettel 1997 for tritanopia): the closest one counts | A difference of at least 7 is a project rule, not a standard. Models disagree, so a pair must stay distinct with all of them |
| Achromatopsia | The same difference between the syntax colors, seen without color | Information only: without color, syntax colors often differ only in lightness |

By default, the checks read the colors that VS Code shows: the theme, then the defaults of VS Code (see [Default colors](#default-colors)). A check whose color the audit cannot resolve, from the theme, the defaults of VS Code or the colors of the extension, is `missing`, which is information. Some views replace a missing color in their own code, and the checks do too: the terminal takes the background of the panel, the cells of a notebook the editor background in high contrast, and, in the Modern UI, the panel the text color of the interface and the strip of tabs the editor background. The terminal of VS Code also changes the color of each character until it reaches a contrast of 4.5:1 on what is behind it (`terminal.integrated.minimumContrastRatio`, 4.5 by default): the checks of the terminal text, of its ANSI colors and of its selected text measure that color, computed as xterm.js does (`terminalColor()`, ported from `rgba.ensureContrastRatio` of xterm.js 6.1.0-beta.337, the version of VS Code 1.147.0). In high contrast, where text needs 7:1, they can still fail. A selected text is corrected on the selection, with both renderers (`CellColorResolver.ts` and `TextureAtlas.ts` for WebGL, `DomRendererRowFactory.ts` for the DOM). An opaque selection shows opaque: xterm.js also computes a transparent version of it (`ThemeService.ts`), which these renderers do not draw. The semantic checks apply when the theme enables semantic highlighting, as VS Code shows semantic colors only then.

The checks also measure a color where VS Code draws it, read in the sources of the pinned release, whose files the comments of `src/audit.ts` name. The debug console is in the panel and the line numbers in the gutter, which have their own backgrounds; the Git color of a selected file only shows when its list does not have the focus; the text found has the color that the theme gives to the matches. A transparent side bar, panel or terminal is composed on the editor background before what is on it. General mode measures the display that VS Code has by default: the Modern UI, with its default tab style and the AI features. `modernUI()` in `src/audit.ts` gives the checks that take the place of those of the classic layout, and `RENAMED_CHECKS` their former labels, for the warning of an exception. Two texts are drawn partly transparent by VS Code itself: `dim()` in `src/details.ts` gives the color that shows, and `MINIMUMS.textDimmed` the minimum of those that are always for information. When the pinned release of VS Code changes one of these displays, change them with `docs/checks.md`. What this does not cover: VS Code draws something else behind these three parts (see [how a check is measured](docs/checks.md#how-a-check-is-measured)).

**Strict mode** (`{ strict: true }`) applies the rules of 365 Day & Night:

- the main text needs 7:1 (editor, terminal, side bar, notebook cells), the styles of WCAG 1.4.1 are failures, and the terminal is measured with the colors of the theme, without the minimum contrast of VS Code;
- where general mode follows what VS Code shows, the checks keep the color, the background or the minimum of `audit.py`. [docs/checks.md](docs/checks.md#differences-between-the-two-modes) lists these differences: a pull request that adds one updates that list. `test/audit-parity.test.ts` and the golden tests of strict mode must not change;
- the checks read only the colors that the theme sets, and a missing one is a failure. The inline chat, notebook, command center and agent session colors still follow the defaults that VS Code derives from other keys, as `audit.py` does;
- a syntax category that no rule of the theme colors is missing, except variables, which take the editor color;
- the keys of `PRIORITY_KEYS` (recent surfaces whose defaults in VS Code ignore the theme) and the semantic rules of `SEMANTIC_ROLES` must be set; the status bar button of the extension (`365DayNight.statusBarButton`) must be readable, and distinct from the status bar text (CIE76 of at least 15);
- the semantic checks apply even when the theme does not enable semantic highlighting;
- `auditVariety()` (strict mode only, since its thresholds are those of the project): the themes of one type must look different from each other. Each pair is compared on the editor background (CIE76 of at least 8, 4 in high contrast), the side bar (7, 4 in high contrast), the accent of the activity bar badge (25), and the mean of 6 syntax colors (18); at most 3 themes may share a hue family (8 sectors of 45° of the CIELAB hue, or neutral). The status bar, the CIEDE2000 means and the color blindness simulations are information.

The colors to tell apart are measured as they show (`distinctColors()` and `DISTINCTION_PLACES` in `src/audit.ts`): a transparent one is composed on the background where VS Code draws it, read in the sources of the pinned release, before the simulation and the color difference. The composition stays there, out of `lab()` and `simulate()`, which keep the results of `colorlib.py`. When the pinned release of VS Code moves one of these colors, update that table, its comment and `docs/checks.md`. `test/alpha.test.ts` covers opaque and transparent colors, no and full opacity, light and dark backgrounds, each background, the visions and the minimum.

Where the package and `audit.py` read a theme differently, the package follows VS Code: a rule for `keyword` also colors `keyword.operator`, while `audit.py` only takes the rules whose scope is exactly the one probed; the package also checks the symbol icons and ANSI colors that VS Code knows when the theme does not set them (not in strict mode). On the 48 themes of 365 Day & Night, these differences do not change any result of strict mode.

### What the audit knows about a result

The reports write a label, a value, a minimum and two colors. The engine knows more, and `src/details.ts` keeps it for the maintainer report: what a check measures, where its minimum comes from, and where its colors come from. It is internal: `src/index.ts` does not export it, and the `Report`, the `ThemeAudit`, the JSON report and its schema do not have it.

- **One audit.** The checks measure `TracedColor` values: a color, and its source. The source is written where the color is read (`Colors`, `syntaxColors()`, `semanticColors()`), composed (`compose()`), drawn by VS Code with an opacity (`dim()`), replaced (`either()`) or adjusted (`terminalText()`), so that nothing is measured twice or rebuilt from a label. `auditTheme()` is `auditWithDetails().audit`, and `auditInputs()` is `(await auditInputsWithDetails()).report`.
- **Same place.** A result and its details are created together, as an `Entry`, then kept at the same index of two lists: `details.themes[i].audit.checks[j]` is about `report.themes[i].checks[j]`. Labels and theme names are not keys: two themes can have the same. `applyConfig()` must keep the order of the results.
- **Minimums are named, not guessed.** A check takes a `Minimum` of `MINIMUMS`, not a number. 3 is `nonText` (WCAG 1.4.11) for an icon, but `syntaxSelected`, `gitIgnored` or `ansiBlack` for a text, which are rules of the project. `policy` says who applies it, `criterion` gives the WCAG criterion whose value it is, and `undocumented` says that [docs/checks.md](docs/checks.md#where-the-minimums-come-from) found no written reason: a report must not give it one. Three values can differ: the one of the criterion (`CRITERIA`), the one that the audit uses there (`value`), and the one applied after the configuration, which stays in the result.
- **Partial rather than wrong.** A derived color gives the keys that its default reads, not which one of them counted: it is not a chain of causes. Themes given to the API without their files have no file. The variety between themes has no details. A theme file or a folder has no fingerprint: the hash of one file would not cover the files that it includes.

- **Same reads.** A second key is read only when the first one has no color (`firstOf()`): an extension can contribute a default that cannot be resolved, and reading it for nothing would stop the audit.
- **One path, for every profile.** The `ci` profile builds the details too, and drops them at the end. They take about 170 kB for a theme. For the 178 themes of the corpus in one command, the peak of memory goes from about 440 to 517 MB, and the time does not change (1.9 s), on macOS arm64 with Node.js 24.

To add a check, choose or add its `Minimum`, and set `area` in `checks()`. `test/details.test.ts` gives an example of each source with the values expected. `verifyDetails()` (`test/details.ts`) then takes every step of every color again, from the files of the theme and the public functions, and must find the color of the result; `npm run test:corpus` does it for the 178 themes of the corpus. A change of this code changes the action bundle too: run `npm run build:action`. To go back, revert the pull request: the results do not depend on the details.

### Same results as 365 Day & Night

`test/audit-parity.test.ts` runs the checks in strict mode on the 48 themes of 365 Day & Night and compares them with the results of `audit.py` and `variety.py` (`test/data/audit-reference.json`): the same checks in the same order, with the same status and minimum, the same pairs and models, and the same values to 0.01. The themes are copied in `test/data/365/`, under the MIT license of 365 Day & Night. To rebuild both from a clone of 365 Day & Night, at the commit to compare with:

```sh
python3 -I test/data/audit_reference.py ../365-daynight-vscode-theme-ext test/data
```

The script gives the labels in English, as the package writes them, and stops on a label it cannot translate: after a change of `audit.py`, add the translation, port the change to `src/audit.ts`, then run `npm test`. To go back to the previous results, check out `test/data/365/` and `test/data/audit-reference.json` from git.

## The command

`src/main.ts` reads the options, `src/report.ts` audits the paths and writes the report. `auditPaths()` gives the report as an object, in the JSON format; `textReport()` writes it for people, and `exitCode()` gives the exit code. `--format text|json|markdown` selects the renderer, with `--json` kept as an alias for `--format json`; contradictory formats fail with exit code 2. Both the space and equals forms take a value.

`src/markdown.ts` exports `markdownReport()`: the same audit, as GitHub Markdown for PR comments and job summaries. It escapes untrusted theme data and neutralizes mentions, preserves configuration reasons and information, and limits the output to 60,000 UTF-8 bytes. A truncation notice explains that the global totals still cover the complete audit. `test/markdown.test.ts` checks real audits, ignored results, unreadable themes, strict variety, hostile strings and large reports. To return to the text output, omit `--format` or use `--format text`; no JSON schema changes are involved.

`src/presentation.ts` holds what both reports share, so that they write the same numbers: `formatMeasure()` writes a measure with its usual decimals, or the fewest more that keep it on the side of its minimum where the unrounded value is; `checkCounts()` and `pairCounts()` count the checks and the pairs of a theme in groups that do not overlap; `pairGroups()` gathers the visions where a pair falls under the minimum; `markdownText()` escapes untrusted text. The rules are described for users in [docs/report-format.md](docs/report-format.md#counts-in-the-text-and-markdown-reports). The module is internal: `src/index.ts` does not export it, and the JSON report does not use it, except `formatMeasure()` for the strings of the variety failures. `test/presentation.test.ts` checks that the groups add up to the totals of the JSON report in both modes, that exceptions limited to one vision are counted once, and that no value around common or configured minimums is written on the wrong side. To change a wording, change it there, then the examples of the README and of `docs/`, which are real outputs.

`--profile ci|maintainer` chooses who the report is for. `ci`, the default, keeps the three formats above byte for byte: the golden tests run every scenario, except those of the review, with and without `--profile ci`. `maintainer` writes the accessibility review of `src/maintainer.ts`, in Markdown only: `src/main.ts` refuses another format, `--json` included, with exit code 2 and a message that says how to get the JSON report. Both profiles use the same audit, the same `Report` and the same exit code, and the maintainer report takes its counts and its escaping from `src/presentation.ts`. `src/maintainer.ts` is internal: `src/index.ts` does not export it, the JSON report and its schema do not change, and the GitHub Action does not use it, so its bundle does not change. [docs/maintainer-review.md](docs/maintainer-review.md) describes its parts.

`src/maintainer.ts` writes the document: what was reviewed, the common parts, the technical result and the commands, with the names of the files as a maintainer knows them. `src/observations.ts` writes the parts about one theme, `src/provenance.ts` says where a color and a minimum come from, and `src/paths.ts` takes the folders of the computer out of a path or a message. Each value comes from the report and its details: nothing is measured again, and nothing is found from a label. The review is never truncated. Its rules:

- A result is in one place, with its own keys. Checks share a line only when their unrounded measure, minimum and sources are the same.
- `owner()` gives a color to the theme or to the defaults only when nothing else has a part in it, the color under a transparent one included. Everything else is mixed: partial rather than wrong.
- `measureCounts()` counts a ratio as measured when it has a value, whatever its status and the configuration. A check ignored without a value is not a measure.
- A shared key says that a change may affect several measures, never that it fixes them. A next step names `colors` or `tokenColors` only where one of them gives the color (`levers()`).
- A common source is given when the details prove it (one rule, or no rule, for a pair; `root()` for a key), never because two colors are the same. `root()` stops at a default that reads several keys.
- What works well is measured and complete: a group with one result not measured or below its minimum, even ignored, is left out.
- No folder of the computer: `src/paths.ts` reads the paths of every system, whatever the one that runs the tests. It knows paths, not secrets.
- The commands name a published version only from 0.2.2 (`isReleased()`): before, they run from the sources.
- No color, score or severity, and no word that judges: `test/observations.test.ts` refuses a color that is not in the audit, and a list of words.

`test/maintainer.test.ts` checks the profiles, the document, the paths, the commands (it runs them, for each kind of input but Open VSX) and the escaping, and `test/paths.test.ts` the paths of macOS, Linux and Windows. `test/observations.test.ts` compares each part with the results, and changes the keys said to be shared, to see that each measure of these themes moves. `docs/maintainer-review-example.md` is the review of a test theme, and a test checks that it is up to date: `node scripts/example.ts` writes it again. To go back, leave out `--profile maintainer`; to remove the profile, revert its pull request: the other outputs do not depend on it.

The JSON format is described by [`schema/report-v1.schema.json`](schema/report-v1.schema.json) (JSON Schema 2020-12), published with the package. The schema refuses unknown fields, so a field added to the report must be added to the schema in the same pull request. Format 1 can gain fields; removing a field or changing its meaning means format 2: a new schema file, `REPORT_FORMAT` in `src/report.ts`, and a line in the CHANGELOG. `test/cli.test.ts` checks every option and exit code, and validates each JSON report against the schema with [Ajv](https://ajv.js.org/), a development dependency.

## Golden tests

`test/golden.test.ts` protects the public behaviors of version 0.4.0, as npm publishes it. For each of the 58 scenarios of [`test/golden.ts`](test/golden.ts), it runs the command from its sources (`node src/cli.ts`) and checks that it gives the exit code of 0.4.0 and writes the same bytes on stdout and stderr, except for the [changes made on purpose](#changes-made-on-purpose). `npm test` runs it, without the network. The scenarios cover:

- the text, JSON and Markdown reports, in general and strict mode, with exit codes 0, 1 and 2;
- the maintainer review in strict mode: four themes that fail, four others that set the colors of the debug console, the 48 themes of 365 Day & Night, and the variety between two themes. In general mode, the review has no scenario: `test/maintainer.test.ts`, `test/observations.test.ts` and `test/syntax.test.ts` compare it with the results and with the example of the documentation;
- an extension folder, theme files of two extensions in one command, and the variety between the themes of an extension;
- four themes written for these tests (`test/data/golden/fixtures/surfaces/`), one per type, where each part of the window has a background of its own, opaque or transparent. In general mode, each rule changes one of their results, also those that change nothing in the other scenarios or in the corpus;
- four others (`test/data/golden/fixtures/modern-ui/`), one per type, where the Modern UI of VS Code shows other colors than its classic layout. For two texts that VS Code draws partly transparent, the high contrast themes have colors that were read on the screen;
- four themes whose rules color some syntax contexts only (`test/data/syntax/`, which `test/syntax.test.ts` uses too): declarations in some languages, constants, parameters, a transparent comment and semantic colors;
- a high contrast theme of 365 Day & Night by itself: dimmed contrasts are information, while syntax pairs fail in general mode;
- a configuration given with `--config` or found in the extension folder: exceptions with their reasons, in one theme or one vision, the warnings of those that pass or match nothing, also when they have the label that a check had in 0.2.2, and thresholds, one of them lowered;
- the measures written with more decimals when rounding would put them on the other side of their minimum (`4.318 < 4.32`, `7.367`), and a Markdown report truncated at 60,000 bytes;
- a theme that cannot be read, reported with exit code 2;
- the errors that stop the command, with their message on stderr: a missing input or configuration, a configuration that is not valid, an extension without themes, no input, unknown or contradictory options;
- `--help`, even after an unknown option, and `--version`.

The inputs written for them are in `test/data/golden/fixtures/`; the others are those of the other tests (`test/data/oracle-extension/`, `test/data/365/`).

### The references

`test/data/golden/0.4.0/` holds what the published package wrote, not what the sources write: one file per output that is not empty, and `manifest.json`, with the version, the integrity of the `.tgz` on npm, the dependencies and the Node.js version it ran with, and for each scenario its arguments, its folder, its exit code, and the size and SHA-256 of each output. An output over 1,000,000 bytes (`MAX_BYTES`), such as the JSON report of the 48 themes of 365 Day & Night, is compressed with Brotli, in a file whose name ends with `.br`. To read it:

```sh
node -p "zlib.brotliDecompressSync(fs.readFileSync('test/data/golden/0.4.0/365-json.stdout.br')).toString()" | less
```

The comparison is byte for byte. Two differences are replaced, each at the places where it is checked, never by a normalization of the whole output:

- the version of the tool: on the first line of the text report, in `tool.version` at the start of the JSON report, on the `Tool version:` line of the Markdown report, in the output of `--version`, and five times in a review (the line *Audited with*, two links to the documentation of that version, two commands). It must be at each of these places, as many times as 0.4.0 writes it, or the test fails; a version anywhere else stays, and differs.
- the folder where the command runs, at the start of the absolute paths of stderr, written `<cwd>/` in the references. Each of these scenarios gives the name of one file in that folder, so that the references are the same on Linux, macOS and Windows.

One difference is measured instead, in the JSON reports only, and only outside the environment where the references were written. The measures come from `Math.pow`, whose last bit differs between the V8 of Node.js 22 and that of Node.js 24, which gives the result of the `pow` function of the system: the published 0.2.2 itself writes `8.051429570996815` with Node.js 22 and `8.051429570996813` with Node.js 24, for the same colors, and Node.js 24 may write other last digits on Linux or Windows than on macOS. So:

- where the tests run with the V8, system and processor recorded in `manifest.json` (`environment`), the JSON reports are compared byte for byte;
- elsewhere, the text around the numbers stays the same byte for byte: keys, labels, colors and statuses included. The numbers are the same too, except the measures of `MEASURES` in `test/golden.ts`: `value` (the contrast of a check), `deltaE2000` and `cie76` (a pair), `deltaE` and `meanDeltaE2000` (the variety). These may differ by at most 1e-12 of their value (`MEASURE_TOLERANCE`), with no absolute tolerance: a measure of 0 stays 0. Over the JSON reports of these scenarios and of the 48 themes of 365 Day & Night, only these keys differ between Node.js 22 and 24, by 1.4e-13 of their value at most, and none near zero.

A minimum, a threshold of the configuration, the ΔE2000 of the rule, a count or the format are compared exactly, even when they change by less than the tolerance, and so are the statuses, even when their measure is within it: a measure that crosses its minimum changes its status. The test says which comparison it used, and prints how many measures differ and by how much. The text and Markdown reports, which round the measures, are always compared byte for byte.

A truncated Markdown report stops at the last whole line under 60,000 bytes, so a version whose escaped form has another length, such as `0.5.0-rc.1`, can move its end: the test then says that the version is not as long as 0.4.0. This limit does not apply to a version of the same length, such as 0.5.0.

The reference is the published 0.4.0. Before advancing it, verify that npm serves the new version, its integrity and dependencies; then update `REFERENCE`, regenerate and verify the npm outputs, and retire the declarations now present in that reference. Preparing or merging a release does not establish npm availability. Keep previous references needed by the control tests: `test/data/golden/0.2.2/` and the frozen declarations in `test/golden-0.2.2.ts` and `test/golden-0.3.0.ts` are fixtures of the control tests only; current golden comparisons do not import those declarations. The outputs of 0.3.0 are no longer needed there and were removed; git keeps them at the tag `v0.4.0`.

### Changes made on purpose

The golden tests fail on any change of these outputs, made on purpose or not. The pull request that makes a change on purpose declares it, and the references of 0.4.0 are not written again:

| Output | Where its changes are declared |
| --- | --- |
| Text, JSON and Markdown reports of general mode | `RULES` in [`test/golden-rules.ts`](test/golden-rules.ts): one rule for each check that changes. `SYNTAX_CHANGES`, in the same file, for the pairs, achromatopsia and the field `syntax`, which the syntax contexts change as a whole. Their wording stays, but for the texts of `TEXT_CHANGES`, in the same file |
| Maintainer review, help, messages on stderr | `INTENDED_CHANGES` in `test/golden.ts`: the text of 0.4.0 and the one written instead. A note of the review is also in `REVIEW_NOTES`, for the inputs of `--compare`. Common text replacements also have `REVIEW_REPLACEMENTS` in `test/golden-review.ts`, for any input of `--compare`; each replaces one complete line exactly once. Complete additions to the review have their own declaration, `REVIEW_ADDITIONS` in the same file |
| Text, JSON and Markdown reports of strict mode, version | Nowhere: they do not change |

All seven declaration lists are empty for the published 0.4.0: it already includes the changes of [#68](https://github.com/mickaellherminez/vscode-theme-audit/issues/68) and [#86](https://github.com/mickaellherminez/vscode-theme-audit/issues/86). The reports, strict reviews and exit codes must match it without applying those changes again. The retained control tests exercise declarations with synthetic changes and archived public fixtures.

The review-addition helper remains available for a future change. With an explicit `where-to-start` declaration, `withoutReviewAdditions()` checks the complete section against the contrast tables before removing it and its anchor: counts, identical composed colors, text or element, every label, transparency, grouping, position, link and unique anchor. It does not import the engine or the functions that write the section. Order among labels of the same kind and color is not prescribed. A missing, extra or inaccurate section fails; the rest still has to match byte for byte. `test/golden-review.test.ts` keeps these synthetic mutations, and confirms that empty active declarations leave the review intact.

A rule gives the task, why the result of 0.4.0 is not what VS Code shows, the theme types where the check changes (all by default), the label of the check in 0.4.0, and what it becomes: its label, the key of its color, the keys of the colors under it, its minimum, the same in every theme type or one for each, and whether it is for information; or `null` when it is removed. Several keys in place of one are read in order, and the first one that has a color gives it. For a text that the terminal corrects, `terminalContrast` gives the contrast that the terminal asks for, 4.5 by default: it is not the minimum of the check, which is 7 in high contrast. Without it, the color is measured as it is. For a text that VS Code itself draws partly transparent, whatever the theme, `opacity` gives its opacity in percent: the color measured is the exact mix with the color under it, rounded once for each channel. For a syntax category, `color` is `{ syntax: <category> }`: the color measured is that of its weakest context. The archived control fixture has examples.

`test/golden-control.ts` then computes the report that the sources must write. It takes the JSON report of 0.4.0, reads the files of each theme with a rule, and measures what the rule declares: both colors as they show, with the correction of the terminal or the opacity when the rule gives it, their contrast and status, with the thresholds and the exceptions of the configuration. It never reads the report of the sources for that. It counts the summaries and the exit code again, and, when a configuration applies, the warnings about the exceptions that name nothing, or only results that pass: a result that a rule gives can add one of them or remove it. It first checks that the same count gives the warnings of 0.4.0 from the results of 0.4.0. For a syntax category, it computes the color of each context of `src/contexts.ts` itself, with the functions that resolve a TextMate stack and a semantic token, keeps the weakest one, and adds its `context`. A declaration of `SYNTAX_CHANGES` makes it compute again, for each theme, the pairs of syntax categories (the main roles in each language, the smallest difference in each vision), achromatopsia, or the field `syntax`. For the origin of a color, it gives selectors distinct marker colors absent from the original context colors, and reads which one the context then takes: the rule is named without tracing it. TextMate and semantic scope resolution have separate marked themes because they parse selectors and invalid colors differently. Whether a semantic foreground applies is checked on the original theme, before marking changes its color index. The rest stays as 0.4.0 wrote it: the order of the checks, the other pairs, the other warnings and the errors.

One of these warnings has its own words, which `renamedCheck()` declares next to the rules: when an exception names a former label, the warning says the new label. The exception does not apply to the new check, whose colors are not the same. `PUBLISHED_RENAMES` in `test/golden-control.ts` freezes the renames published since 0.3.0, which 0.4.0 keeps, independently of the current engine; they apply both when validating its reference warnings and when computing the new ones. Current rules supply any additional renames. Archived 0.2.2 reports predate the published renames and use only their declared rules. When advancing the reference, review this frozen map along with the retired declarations.

The archived syntax-control tests compare current sources with 0.2.2 using the archived rules relative to 0.2.2 (`test/golden-0.2.2.ts`), then those relative to 0.3.0 (`test/golden-0.3.0.ts`, the change published in 0.4.0), then the current rules. When the reference advances, move its retired rules to a frozen file of the same kind instead of deleting them. Keep `test/data/365/` unchanged when a new measure reveals a real theme failure. The derived fixture `test/data/golden/fixtures/contrast-information.json` changes only the inactive selection background for general-mode review tests that need no failed contrast while retaining dimmed text given for information; it is not a correction of the 365 corpus.

The text and Markdown reports must be those of this report, with the wording of 0.4.0: from the JSON report of 0.4.0 as it is, `src/report.ts` and `src/markdown.ts` must still write the text and Markdown reports of 0.4.0, byte for byte. So the golden tests fail when:

- a result differs without a rule, or a check is added, removed or moved. The failure of a JSON report names the theme, the check and both results;
- the sources do not give what a rule declares;
- a rule changes no result of the scenarios: nothing would show that the sources apply it, so it needs a scenario that it changes;
- a text or Markdown report says something else for the same results, even in general mode only, and even when a rule applies;
- the sources do not write a text of `TEXT_CHANGES`, or this text is about no result of the scenarios.

The control uses the functions of the package that read a theme, find the color of a key, compose and compare two colors, and correct a text of the terminal. It proves that the sources do what the rules say, not that a rule is what VS Code shows: the pull request that adds the rule gives that proof. `test/golden-control.test.ts` tests the control itself, with rules written for it and with errors added on purpose: a status, a color, a minimum, a check removed or added, a pair, the order, another wording, a text change that does not fit the report. For the warnings about the exceptions, it must refuse a warning that is missing, written twice, moved or written with another word, those of 0.4.0 when the results change them, and a former exception applied to the new check. For the text that the terminal corrects, the color that it must accept was read on the screen of VS Code, and it must refuse the color of the theme, another one, another status, and a correction that no rule declares. For a text drawn at 50% or 60%, four colors read on the screen are accepted, and it must refuse the color of the theme, another opacity, an opacity rounded to 8 bits, and a channel one unit away. For a contrast given for information, it must refuse a failure, a result that passes, a lower minimum, and a count or an exit code that does not follow. For the syntax contexts, on a theme of 365 Day & Night with rules of `tokenColors` and `semanticTokenColors`, it must refuse the pairs, achromatopsia or the field `syntax` without their declaration, the contrasts without their rules, and in the report another context or none, another ratio, other contexts for a pair or for achromatopsia, another difference, and a context with another color, origin or selector, left out or moved.

A rule can give a kind of result that 0.4.0 never gives, such as a contrast for information. The functions of 0.4.0 write it as another kind, so its wording has to change: `TEXT_CHANGES` declares each of these changes by itself. It gives the task, why the text of 0.4.0 does not fit, the results that it is about, a result that 0.4.0 gives and writes in the same way, and, for the checks of a theme, the text that the functions of 0.4.0 write and the one written instead. The control replaces this text once, in the line that counts the checks of each theme with such a result, and refuses it when the line does not have it exactly once. Everything else in the reports stays, byte for byte: a truncated Markdown report keeps the lines that fit its limit once the new text is there.

The golden tests run without npm: when a rule applies, the functions of the sources also write the text and Markdown reports that are expected. They never write the results of a text change for the control, which puts the result that 0.4.0 writes in the same way in their place: otherwise, an error would be the same on both sides. `--compare`, below, writes the expected reports with the functions of the published 0.4.0, and checks that it does write both results in the same way. A kind of result without a text change is not seen by the golden tests, only by `--compare`.

To declare a change of general mode, change the sources and run `node --test test/golden.test.ts`, which names the first results that change without a rule; add a rule for each check that changes, and run it again. To go back, remove the rules together with the change of the sources.

An intended change gives why, the exact text that 0.4.0 writes, the exact text written instead, and the scenarios whose outputs contain it. The test replaces that text once in each of these outputs, checks that no other scenario writes it, and compares the rest byte for byte. It refuses a change of the reports, which have rules or do not change.

### Writing the references again

```sh
node scripts/golden.ts --check   # run the scenarios with 0.4.0 from npm and compare with test/data/golden/0.4.0/
node scripts/golden.ts           # write test/data/golden/0.4.0/ again
```

The script needs the network. It downloads the `.tgz` of `vscode-theme-audit@0.4.0`, checks its SHA-512 against `REFERENCE.integrity` in `test/golden.ts`, the integrity that npm publishes, and installs it into a temporary folder with the dependencies of `package-lock.json` at that time (jsonc-parser 3.3.1, yauzl 3.4.0, pend 1.2.0). It runs each scenario twice with the Node.js that runs the script, and stops if both runs differ, or if an exit code is not the one that the scenario expects. The outputs of 0.4.0 do not change: `--check` shows that the references are still what npm gives, comparing them as the tests do, and names the JSON reports whose measures differ in their last digits. Write them again only after adding or changing a scenario or a fixture, with Node.js 24, as `manifest.json` records, so that the diff of `test/data/golden/` shows only what changed; read it before committing it. A report of general mode needs a scenario that gives the JSON report of the same audit: the control starts from it.

Once npm serves the next release, it becomes the reference, in a pull request of its own:

1. In `REFERENCE` of `test/golden.ts`, give its version, its integrity (`npm view vscode-theme-audit@<version> dist.integrity`) and the dependencies of `package-lock.json` at its tag.
2. Run `node scripts/golden.ts`, which writes its outputs in a folder of their own, and compare it with the previous one (`git diff --no-index test/data/golden/<previous> test/data/golden/<new>`): only the declared changes and the version may differ. Keep previous references needed by the control's regression tests.
3. Empty `RULES`, `SYNTAX_CHANGES`, `TEXT_CHANGES`, `INTENDED_CHANGES`, `REVIEW_NOTES`, `REVIEW_REPLACEMENTS` and `REVIEW_ADDITIONS`, since the new references have these changes. A text declaration whose kind of result is already in its reference is unused and must fail the control.
4. Update the version in the comments of `test/golden.ts`, `test/golden.test.ts` and `scripts/golden.ts`, in this document and in [test/data/README.md](test/data/README.md).

### Comparing other inputs with 0.4.0

```sh
node scripts/golden.ts --compare <input>... [--out <folder>]
```

Each input, a theme file, an extension folder or a `.vsix`, is audited by 0.4.0 and by the sources, from the current folder and with the same Node.js: the text, JSON and Markdown reports in general and strict mode, and the maintainer review in strict mode, 7 runs each. They are compared byte for byte once the version is replaced as above, and the rules of `test/golden-rules.ts` apply to the reports of general mode, as in the golden tests. Where a rule changes a result, the functions of the published 0.4.0 write the text and Markdown reports that are expected, so that any other wording than the texts of `TEXT_CHANGES` shows. When there are rules, a `.vsix` is extracted into a temporary folder, to read its themes. A rule that changes no result of these inputs is not an error here.

The intended changes of the review name the scenarios whose text they replace, so `--compare` does not use them. `REVIEW_NOTES` in `test/golden.ts` declares the notes for any input instead: the labels of the checks, and the note that the sources write at the end of the first cell of their rows. The expected review is the one of 0.4.0 with these notes and the exact common-line replacements of `REVIEW_REPLACEMENTS`. `withoutReviewAdditions()` validates the declared sections before removing them from the candidate for comparison. The rest must match byte for byte: a missing note, a note in another row or an undeclared text fails. The golden tests check that both declarations give the same text for the scenarios.

The script prints, for each input, its number, how many runs are identical, how many have declared changes only, and those that differ. It ends with the totals, the number of results that each task of the rules changes, the number of themes where a text changes, the number of notes added to the strict reviews, and the number of rules that change none. It exits with 0 when no run differs, and 1 otherwise. It names no theme, no input and no result, so that its output can be shared even when the inputs are private, such as the themes of the pilot. `--out` writes both outputs of each difference, with the exit code, into a folder that must be outside the repository, and, for a report of general mode or the maintainer review of strict mode, what differs from the output expected (`*.differences.txt`): the results of a JSON report, or the first line of a text or Markdown report, or of the review. These files name the themes and give their results: keep them as private as the inputs.

For the corpus:

```sh
npm run corpus
node scripts/golden.ts --compare .cache/corpus/*.vsix   # 20 inputs, 140 runs
```

To go back: the golden tests are not part of the package. `test/golden.ts`, `test/golden-rules.ts`, `test/golden-control.ts`, `test/golden.test.ts`, `test/golden-control.test.ts`, `scripts/golden.ts` and `test/data/golden/0.4.0/` can be removed together, without changing the package, its outputs or the action. Keep `test/data/golden/fixtures/`, which other tests use.

## The corpus

The package is also tested on real themes: the 20 most downloaded extensions of the Themes category of [Open VSX](https://open-vsx.org/) on 20 November 2026, 178 theme files. [`test/corpus/extensions.json`](test/corpus/extensions.json) fixes the version of each one and the SHA-256 of its `.vsix`, so that the test does not change when an extension publishes a new version.

The `.vsix` files are not committed: not every license of these extensions allows it, some have terms of their own and one gives no license. `npm run corpus` (`scripts/corpus.ts`) downloads those that are missing from Open VSX into `.cache/corpus/`, ignored by git, and checks their SHA-256. It needs the network once; after that, the files come from the cache.

```sh
npm run test:corpus   # download what is missing, then run test/corpus/*.test.ts
```

The test extracts each `.vsix` into a temporary folder as VS Code installs it: with [yauzl](https://github.com/thejoshwolfe/yauzl), the zip library of VS Code (a development dependency), only the entries under `extension`. It audits each extension in both modes and checks that nothing crashes, that each report is valid against its schema, and that the themes and warnings are those of [`test/corpus/expected.json`](test/corpus/expected.json): the empty colors of Monokai Pro, the `null` values of Night Owl, the arrays of GitHub Theme. It does not compare the measures: the other tests do that. `npm test` does not run it, so that it stays offline.

To move an extension of the corpus to another version, in a pull request of its own:

```sh
node scripts/corpus.ts --update <publisher.name>@<version>
npm run test:corpus
```

The script downloads that version and checks its SHA-256 against the one that Open VSX publishes. It then writes the version and the SHA-256 in `extensions.json` and writes `expected.json` again. The pull request shows the change of the themes and the warnings, to be explained in its description. After a change of the package that changes the themes or the warnings on purpose, `node scripts/corpus.ts --expected` writes `expected.json` again.

To go back, check out `test/corpus/` from git and run `npm run test:corpus`: the previous version is downloaded again. To free the space (about 23 MB), delete `.cache/corpus/`.

## Checks

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint, with the strict type-checked rules of typescript-eslint |
| `npm run typecheck` | TypeScript, without writing files |
| `npm test` | The tests of `test/*.test.ts`, with the test runner of Node.js, without the network |
| `npm run build` | Compiles `src/` to `dist/`, the only folder of code published to npm |
| `npm run build:action` | Bundles the GitHub Action and its licenses into `action/dist/`, tracked in Git and excluded from the npm package |
| `npm run check:action` | Builds the action in memory and compares it with the shipped files without changing them |
| `npm run test:action` | Runs the shipped action from an isolated folder without `node_modules` or the repository sources; also checks VSIX extraction and licenses |
| `npm run test:package` | Builds, then checks the content of the package that npm would publish (`test/package/`): `dist/`, the JSON schema, README, LICENSE, CHANGELOG and THIRD-PARTY-NOTICES only, under 155 kB (611 kB unpacked) |
| `npm run check` | Lint, types, source tests, npm build and package tests, then action reproducibility and isolated action tests; it does not rewrite the shipped action |
| `npm run test:corpus` | The corpus test, after downloading what the cache lacks |
| `node scripts/golden.ts --check` | Runs the scenarios of the golden tests with the published 0.2.2, and checks that `test/data/golden/0.2.2/` still gives its outputs (needs the network) |

The [CI workflow](.github/workflows/ci.yml) runs them on every pull request and every push to `main`, on Linux, Windows and macOS, with Node.js 22 and 24: theme authors use all three, and paths (`include`, `tokenColors` as a file, extension folders) differ between them. It also runs the built command. Its corpus job runs on the same systems, and keeps the `.vsix` files in a GitHub Actions cache, downloaded again only when `extensions.json` changes. `.gitattributes` keeps line feeds in every text file, so that Windows checks out the same bytes as the other systems.

The CI, the [action workflow](.github/workflows/action.yml) and the [public action workflow](.github/workflows/action-public.yml) run once per commit. A branch is tested through its pull request: the `pull_request` event tests the merge of the branch with `main`, which is what `main` gets. A push to another branch starts nothing: to test a branch before its pull request, open a draft pull request, or run the workflow by hand from the Actions tab (`workflow_dispatch`, then choose the branch). When a new commit arrives on a pull request, the run of the previous commit is cancelled (`concurrency` with `cancel-in-progress`), since only the last commit can be merged. Every run on `main` and every run started by hand has its own group, so none of them is cancelled or replaced. Before this rule, each commit of a pull request ran these workflows twice, once for the push and once for the pull request, and asked for ten macOS jobs: GitHub cancelled some of them for lack of a runner ("The job was not acquired by Runner"), without running any step. Such a job is not a failure of the code: run it again from the Actions tab (Re-run failed jobs). To go back to the previous triggers, set `branches: ['**']` under `push` and remove the `concurrency` block in these three workflows.

The size limit of the package is in `test/package/package.test.ts` (`MAX_SIZE`, `MAX_UNPACKED_SIZE`): 155 kB, raised from 150 kB for the syntax contexts in the audit, and before from 140 kB for their table ([syntax contexts](#syntax-contexts)). Version 0.2.2 raised it from 120 kB for the maintainer review. When the package grows on purpose, raise it in the same pull request and say why; `npm pack --dry-run` gives the sizes. A file added to the package (`files` in `package.json`) is added to the list of that test.

The [CodeQL workflow](.github/workflows/codeql.yml) looks for security problems in the TypeScript code and in the workflows, on every pull request to `main`, on `main` and every Monday. Its results are in the Security tab.

## The GitHub Action

`action.yml` starts `action/dist/index.cjs` with the Node.js 24 runtime of GitHub Actions. `action/index.ts` embeds the package version at build time, and no other field of `package.json`, and starts `action/run.ts`, which reads literal inputs from the environment, calls `auditInputs()` directly, writes Markdown to `GITHUB_STEP_SUMMARY` and a copy in `RUNNER_TEMP`, sets its outputs, and returns 0, 1 or 2. It uses no shell, npm install, token or PR-comment API. The source tests inject an environment and output functions; each test file has its own temporary folder.

After changing anything used by the action, including its embedded package version or third-party notices:

```sh
npm run build:action
npm run check
```

Include `action/dist/index.cjs` and `action/dist/LICENSES.txt` in the same change. `scripts/action.ts` uses the pinned esbuild development dependency and records all bundled dependencies' license files, the project license and the existing third-party notices. It prefers the ESM entry of `jsonc-parser`: the UMD factory hides relative `require()` calls from the bundler. The isolated VSIX and configuration tests check that the action actually contains its dependencies. To undo a change, restore its sources, manifest/lockfile and generated action files together, then run the checks. The npm `dist/` stays generated and ignored; the action's `action/dist/` is deliberately tracked in Git.

`scripts/action.ts` gives esbuild only `{ "version": … }` for `package.json` (its `package-version` plugin), and the isolated action tests check that the bundle contains no other field. A change to the scripts or development dependencies of `package.json`, such as most Dependabot updates, therefore leaves the bundle unchanged. A change of the package version, or of the code of a bundled dependency (`yauzl`, `jsonc-parser` and their own dependencies), changes it: the `checks` jobs then fail at `npm run check:action`, with `action/dist/index.cjs: differs from the sources`. For a Dependabot pull request, check out its branch, run `npm run build:action`, review the change of `action/dist/`, commit it and push. Dependabot then no longer resolves conflicts in that pull request by itself, and `@dependabot recreate` would discard the rebuild. To embed the whole `package.json` again, remove the plugin from `scripts/action.ts` and the test `the shipped action embeds the package version and no other field of package.json`, then run `npm run build:action` and `npm run check`.

The [action workflow](.github/workflows/action.yml) demonstrates the action in this repository on Linux, Windows and macOS, with the committed bundle of the checked-out revision and existing theme fixtures. It does not install dependencies or rebuild the action before calling it. Expected failures use `continue-on-error` and are asserted afterward; a production audit should fail its job normally. The existing CI also checks bundle reproducibility and isolated execution on both supported Node.js versions. This demonstration replaces a separate sample repository; it does not claim adoption by another repository.

The [public action workflow](.github/workflows/action-public.yml) verifies download of the reviewed 0.4.0 action commit `919b3e48e04b238781a98822990293addb0b1966` on Ubuntu. A non-cone sparse checkout keeps only the theme fixtures, their configuration and the assertion script; a guard checks that the local action, engine sources and npm dependencies are absent. It calls the public action for the same success and expected failures, then checks the outputs and saved reports. This tests a fixed public revision; the three-system local demonstration tests the candidate commit. No new repository is needed.

To update the public test, commit and review the action changes, then replace all three public `uses` references and the matching SHA references in the README, action guide and this file with that commit's full SHA. The action commit and the reference update can be pushed together: the referenced commit is then in the branch history before the workflow starts. Rerun the workflow and inspect the actual job summary. Restore the previous references to go back. Before the first Marketplace listing, verify that the public test names the intended version and has passed. The owner publishes the listing on github.com; see [the action guide](docs/github-action.md#publication-on-the-marketplace) for requirements, the release/tag interaction and removal. Never create a version tag merely to test the listing: it triggers the npm release workflow.

Dependabot does not update this reference: `.github/dependabot.yml` ignores `mickaellherminez/vscode-theme-audit` in its GitHub Actions updates, which still update the other actions. A Dependabot update had replaced the reviewed 0.2.0 commit with a later commit of `main`, so that the public test no longer tested the version that the documentation names. `test/action.test.ts` checks that the public test and the README name the same commit. To let Dependabot update it again, remove the `ignore` entry.

## Pilot with theme authors

Follow the [pilot protocol](docs/pilot.md) for issue #19. It fixes the four feedback questions, records the audited input and tool version, and separates the corpus baseline from actual author feedback. Participant records, reports, contact details and replies stay outside the public repository and public CI artifacts. Only aggregated findings and the resulting decision belong in the public summary.

An invitation asks for participation and a private delivery channel before sharing a report. Keep drafts local until the maintainer authorizes outreach; do not post audit results in public issue trackers. A verified problem can become a separate, reproducible issue after removing identifying details or obtaining permission. The protocol also explains withdrawal and how to remove an optional audit workflow.

## Releases

Versions are published to npm only by the [release workflow](.github/workflows/release.yml), when a version tag is pushed. npm authenticates the workflow with OpenID Connect ([trusted publishing](https://docs.npmjs.com/trusted-publishers)): no npm token is stored in the repository. npm publishes the [provenance](https://docs.npmjs.com/generating-provenance-statements) of each version with it, which links the package to the workflow run and the commit it was built from; the npm page of the package shows it. `publishConfig` in `package.json` makes the package public and asks for this provenance.

To release a version:

1. **A pull request for the release**, from a branch such as `release/0.4.0`. It changes the version with `npm version 0.4.0 --no-git-tag-version`, which writes `package.json` and `package-lock.json`, then runs `npm run build:action` to update the version embedded in the shipped action, and `node scripts/example.ts` for the one of the example of the maintainer review. In the CHANGELOG, it renames `## [Unreleased]` to `## [0.4.0] - YYYY-MM-DD`, with the planned day of the release, and adds an empty `## [Unreleased]` above it. It also updates the README and the examples in `docs/` to describe the new version, without claiming that npm serves it before publication. Include the generated action files in the version commit. A second commit pins the public action test and the matching documentation to that reviewed version commit's full SHA; push both commits together and run the test. The pinned action bundle must be identical to the candidate bundle after this documentation update. Merge once the CI passes and the release has been approved. If publication moves to another day, update the CHANGELOG date before pushing the version tag.
2. **The tag**, on the merged commit of `main`:

   ```sh
   git switch main && git pull --ff-only
   git tag -a v0.4.0 -m "0.4.0"
   git push origin v0.4.0
   ```

3. **The workflow** then runs, in the `npm` environment of the repository. It checks that the tag is on `main` and names the version of `package.json`, and that npm is recent enough for trusted publishing (11.5.1 or later). It then runs `npm run check` and publishes to npm. Last, it creates the GitHub release, whose notes are the section of the CHANGELOG for that version (`scripts/release-notes.ts`). A failed step stops the release before anything is published, except the GitHub release, which comes last: if it fails, run its command again from the workflow file.
4. **The published package** is then checked by [`published.yml`](.github/workflows/published.yml), which the release workflow calls: on Linux, Windows and macOS, with Node.js 22 and 24, it waits until npm serves the version, then runs `npx vscode-theme-audit@<version> --version` in an empty folder and audits the 48 themes of `test/data/365` in strict mode, in text and in JSON: they must pass every check. Strict mode has the rules of these themes, which pass it with every published version. In general mode, all 48 fail since 0.3.0 on syntax pairs; 36 also fail on the Command Center, and since 0.4.0 the 24 high contrast ones also fail on the text of an inactive selection. Check also the npm page of the version, which shows its provenance.

The same check runs by hand on any published version, `latest` by default: `gh workflow run published.yml -f version=0.1.0`, or **Actions**, **Published package**, **Run workflow**. A pull request that changes `published.yml` runs it on the latest version.

Only release versions (`v1.2.3`) start the workflow: a prerelease would need its own npm dist-tag, which the workflow does not set.

### The first version

npm can configure a trusted publisher only for a package that already exists. The first version, 0.1.0, is therefore published once with a short-lived token, by the same workflow, so that it still has its provenance:

1. On npmjs.com, **Access Tokens**, **Generate New Token**: a granular access token with the permission *Read and write (publish and stage)* on *All Packages* (the package does not exist yet), *Bypass two-factor authentication* checked (the workflow cannot type a code), and the shortest expiration (1 day).
2. On GitHub, in the settings of the repository, **Environments**, `npm`: a secret `NPM_TOKEN` with this token. The workflow gives it to npm as `NODE_AUTH_TOKEN`.
3. Push the tag `v0.1.0`, as above.
4. Once 0.1.0 is on npm: in the settings of the package on npmjs.com, **Trusted Publisher**, GitHub Actions, with the user `mickaellherminez`, the repository `vscode-theme-audit`, the workflow `release.yml` and the environment `npm`. Under **Allowed actions**, check *Allow `npm publish`*: the workflow publishes directly. npm advises against it and prefers staged publishing, where each version waits for a maintainer to approve it with two-factor authentication; the workflow would then run `npm stage publish`. Then **Set up connection**. In **Publishing access**, choose *Require two-factor authentication and disallow bypass 2fa tokens*, then **Update Package Settings**.
5. Delete the secret `NPM_TOKEN` on GitHub and the token on npmjs.com.

From then on, the workflow publishes without a token. A new trusted publisher stays *Pending validation* until a version is published with it, which must happen within 2 days: 0.1.1 was published for that, without a token. If a connection expires before a release, delete it and create it again with the same fields, just before pushing the tag.

### Going back

npm never allows a version number to be used again, even after it is removed. To withdraw a version, publish a fixed one, then mark the bad one with `npm deprecate vscode-theme-audit@<version> "<reason>"`: npm warns whoever installs it. `npm unpublish vscode-theme-audit@<version>` removes it only under the [conditions of npm](https://docs.npmjs.com/policies/unpublish), such as within 72 hours of its publication. A GitHub release can be deleted with `gh release delete v<version>`, and its tag with `git push origin --delete v<version>`. A tag pushed by mistake, before the workflow publishes, can be stopped by cancelling the workflow run.

## Documentation

| File | For | Content |
| --- | --- | --- |
| [README.md](README.md) | Theme authors | Every way to run it, the options and exit codes, how to read the report, the CI, the API, the limits, how to uninstall |
| [docs/checks.md](docs/checks.md) | Theme authors | Every check, its keys, its minimum and its references |
| [docs/report-format.md](docs/report-format.md) | CI and scripts | The JSON report, field by field |
| [docs/github-action.md](docs/github-action.md) | Theme authors and maintainers | Action inputs, outputs, demonstration, fixed versions, Marketplace publication and removal |
| [docs/syntax-contexts.md](docs/syntax-contexts.md) | Theme authors and contributors | What VS Code gives to the syntax of five languages, by category and role. Written by `scripts/contexts.ts` |
| [docs/pilot.md](docs/pilot.md) | Pilot participants and maintainers | Private reports, shared questions, aggregate findings, completion and withdrawal |
| [CHANGELOG.md](CHANGELOG.md) | Everyone | The changes of each release |
| This file | Contributors | How the package follows VS Code, and how it is tested |

The examples of the README and of `docs/` are real outputs of the command on the test themes of `test/data/oracle-extension/`: after a change of the checks or of the report, run the command again and update them. The README is published on npm with the package, and links to the other files of the repository.

The last section of the README, `Trademarks`, names the author and attributes the trademarks of other owners that the README uses. When the README starts naming another product, add its attribution there, in the wording that its owner publishes, as a paragraph of its own, and follow any rule of that owner for the text itself (the README writes "Eclipse Open VSX™" at its first and most prominent mentions, as the Eclipse Foundation asks); remove an attribution when the README no longer names the product. To go back, delete the section: it does not change the package or the action. The npm page shows the README of the latest published version, so a change there appears on npm with the next release.

The README opens with the project banner: a `<picture>` element inside the level 1 heading, so the alt text of the image is the heading. It shows `.github/assets/readme-banner-dark.svg` when the operating system or browser uses a dark appearance (`prefers-color-scheme: dark`), and `.github/assets/readme-banner-light.svg` otherwise. GitHub does not apply its own theme setting to this choice: a reader can see the light banner on a dark GitHub page, or the reverse. Each banner therefore has its own opaque background, the color of the matching GitHub background (white `#FFFFFF` for the light banner, `#0D1117` for the dark one), so its text stays readable whichever banner is shown; when the themes match, the background blends into the page. Their text is drawn as outlines: they contain no script, external reference or font. To replace a banner, keep its file name, its own background and these points, then measure its colors on that background: at least 4.5:1 for the text, 3:1 for the logo shapes ([WCAG 1.4.3 and 1.4.11](https://www.w3.org/TR/WCAG22/#contrast-minimum)). From the root of the repository:

```sh
node -e '
const { readFileSync } = require("node:fs");
import("./src/index.ts").then(({ contrast }) => {
  for (const [name, background] of [["light", "#FFFFFF"], ["dark", "#0D1117"]]) {
    const svg = readFileSync(`.github/assets/readme-banner-${name}.svg`, "utf8");
    const colors = new Set(Array.from(svg.matchAll(/fill="(#[0-9A-Fa-f]{6})"/g), (m) => m[1].toUpperCase()));
    colors.delete(background);
    for (const color of colors) console.log(name, color, "on", background, contrast(color, background).toFixed(2));
  }
});'
```

The README refers to the banners by relative paths, which GitHub resolves. The npm page shows the README of the latest published version: check after each release that it shows the banner, with a light and a dark appearance. If npm does not resolve the relative paths, use absolute URLs on the `main` branch instead (`https://raw.githubusercontent.com/mickaellherminez/vscode-theme-audit/main/.github/assets/...`). The npm pages of earlier versions then load the banners from `main` as well: renaming or removing the files also removes the banner from those pages. To remove the banner, replace the `<h1>` element with `# vscode-theme-audit` and delete the two files. The banners are not part of the npm package.

Below the banner, a centered paragraph holds two badges from [shields.io](https://shields.io/): the npm version, linking to the npm page, and the status of the [CI workflow](.github/workflows/ci.yml) on `main`, linking to its runs. Both set `color=0B7F7A`, so their white text reaches 4.85:1 on the right part, and 7.46:1 on the `#555555` label; the default colors are below 4.5:1 (npm `#EA7233` 3.02:1, workflow status `#44BB00` about 2.5:1), and the native GitHub Actions badge cannot change its colors. With a fixed color, the CI badge says "passing" or "failing" in words: its meaning does not rely on color. To check a badge, download it and list its colors, then measure white on each of them with `contrast` as for the banners:

```sh
curl -sL 'https://img.shields.io/npm/v/vscode-theme-audit?color=0B7F7A' | grep -oE 'fill="#[0-9a-fA-F]{3,6}"' | sort -u
```

To remove a badge, delete its `<a>` element; to go back to the previous README, replace the paragraph with `[![npm version](https://img.shields.io/npm/v/vscode-theme-audit)](https://www.npmjs.com/package/vscode-theme-audit)`. If the CI workflow is renamed, update the file name in both the badge and its link.

## Pull requests

Each change starts from an issue, and its pull request links to it. Describe what changes, what you checked, and update the [CHANGELOG](CHANGELOG.md) and the documentation that the change touches.
