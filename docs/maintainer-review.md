# The maintainer review

`--profile maintainer` writes the result of an audit for the people who make a theme. The audit is the same as with the other reports: the same checks, minimums and exit code. Only the report changes. [A real review](maintainer-review-example.md), of a test theme of this repository, shows each part. The sources write it: between two releases, it can have changes that the version it names does not have yet (see the [CHANGELOG](../CHANGELOG.md)).

This profile comes with version 0.2.2: 0.2.1 and earlier versions refuse the option.

```sh
vscode-theme-audit path/to/my-extension --profile maintainer > review.md          # every theme of an extension
vscode-theme-audit path/to/themes/my-theme.json --profile maintainer > review.md  # one theme, for a shorter review
vscode-theme-audit open-vsx:publisher.name --profile maintainer > review.md       # a published extension
```

`--strict` and `--config` work as with the other reports. The review is in Markdown only: `--profile maintainer` with `--json`, `--format json` or `--format text` is an error, and `--json` alone gives every measure, for a program.

## What it is, and what it is not

It measures colors, says where they come from, and suggests what to look at. It is not a certification and not a judgment of the design. It has no score, no severity and no suggested color, and it asks for no change: the maintainers know what their theme is for.

A measure below a minimum does not establish non-conformance with WCAG: whether each criterion applies to each part of VS Code was not studied. A theme that reaches every minimum is not accessible for that reason alone either.

## Its parts

With several themes, a table gives them with a number. Each theme has the parts from “At a glance” through “Additional observations”; “Where to start” appears only when a contrast ratio is below its applied minimum. The others are common.

| Part | What it gives |
| --- | --- |
| At a glance | How many results of each kind: contrast ratios, styles, color pairs, results of a pair in a vision, and, in strict mode, color differences and required keys. Each kind says how many are at or above the minimum, below it, below it and ignored, below it for information, or not measured. Their totals never mix |
| Where to start | The failed contrast ratios whose two composed colors are identical: text first, then borders, icons and indicators, grouped by color. Fully transparent colors are marked. If none has identical colors, one sentence says so. A link leads to “Before changing a color” when that subsection exists |
| What already works well | Main measures that reach their minimum (text, cursor, focus...), and groups where each result was measured and reaches it. A group with one result below its minimum or not measured is not there, even when the configuration ignores it |
| Contrast opportunities | Each contrast ratio below its minimum, with the two colors measured and their sources, in three groups: theme-defined colors, theme colors combined with defaults, and default-provided colors. When a key also colors something that its name does not say, the row says it: `debugConsole.infoForeground` is the color of the standard output of a debugged program too. A suggested next step for each group. Then the keys and rules that several of them use: changing one may affect all of them |
| Color distinction observations | The pairs below the minimum CIEDE2000 difference, with each of their results: normal vision, and protanopia, deuteranopia and tritanopia, simulated. The pairs that share one rule, or that no rule colors, are together. In general mode, each syntax pair names the two contexts compared ([below](#the-syntax-in-general-mode)) |
| Additional observations | Styles, colors that were not resolved or that the theme does not set, the contrast of the texts that VS Code dims, when it is below the minimum, for information ([which ones](checks.md#text-that-vs-code-dims)), what the configuration ignores with its reasons, syntax color distinctions under simulated achromatopsia, in general mode the other roles of the syntax colors below the minimum, and the color differences of strict mode |
| Variety between the themes | Strict mode only: the comparison of the themes of one type |
| Understanding the findings | What a measure, a WCAG reference, a project-defined threshold, a strict mode rule and a configured value are, and what each minimum and source of the review means |
| Methodology and limitations | How the colors are resolved and compared, which display of VS Code is measured (in general mode, the Modern UI with its default tab style and the AI features), what VS Code does to the colors, such as the correction of the text of the terminal, and what the audit does not cover. In general mode: the languages and roles of the syntax colors, the semantic colors, and the grammars that the extension injects |
| Technical audit result | The status, the exit code and the results that block under the current policy, as in a CI, without the exceptions and the information. Then the warnings |
| How to reproduce this review | The commands for the same review, and what each SHA-256 covers |

“Where to start” is an addition of 0.3.0, in both general and strict mode. It is a reading aid: every listed result stays in “Contrast opportunities” with its measure, applied minimum and sources. Results ignored by the configuration, information and missing colors are excluded. A fully transparent border can be intentional; the list asks for no change.

## How to read a source

`#7B7F86` `input.placeholderForeground` (VS Code default, which reads `foreground` (VS Code default)), transparent (`#CCCCCC80`) over `#2A3140` (`input.background`)

The color measured is `#7B7F86`. The theme does not set `input.placeholderForeground`. Its default is transparent, and reads `foreground`, which the theme does not set either. It was composed over `#2A3140`, the color of `input.background`, which is behind it.

VS Code draws the text of the Command Center, and the tabs that are not active in high contrast themes, partly transparent, whatever the theme. The source then gives the color of the theme, the percentage and the color under it:

`#94979A` `commandCenter.foreground` (set by the theme), `#F0F3F6` drawn by VS Code at 60% over `#0A0C10` (`titleBar.activeBackground`)

A default can pass a theme color through unchanged; its source still counts as a default. The groups follow these sources independently of the measured ratio.

The three groups follow every color that has a part in the measure, the one under a transparent color included:

- **Theme-defined colors:** nothing but keys and rules of the theme, or of the files that it includes.
- **Default-provided colors:** nothing but defaults, of VS Code or of the extension.
- **Theme colors combined with defaults:** everything else. A default that reads a key of the theme is there, even when it may have kept another key, and so are a transparent default over a color of the theme, a scope that no rule colors, and a color that the terminal adjusts.

A source says only what the audit knows. A default can read several keys and keep one of them: it gives the keys, not which one counted. Two colors that are the same do not have one cause for that reason: the review says that results go together only when their sources prove it. Checks share a line only when they are the same measure before rounding, with the same minimum and the same sources.

## The syntax in general mode

General mode measures keywords, functions, strings, numbers, classes, comments and variables in several contexts of five languages ([the checks](checks.md#syntax)). The review names them:

- **A contrast** gives its weakest context, then the other contexts below the minimum and those that reach it, each with its ratio:

  > `Token: variable`<br>Syntax: **2.36:1**, minimum 4.5:1<br>WCAG 1.4.3<br>Lowest: **Python, constant declarations**<br>Also below the minimum: constant declarations in Rust (2.36:1); parameter declarations in TypeScript, JavaScript, Python and Go (2.55:1)<br>At or above the minimum: variable references and variable declarations in TypeScript, JavaScript, Python, Rust and Go; constant references and parameter references in TypeScript and JavaScript; constant declarations in TypeScript, JavaScript and Go; parameter declarations in Rust (16.40:1)

  The words distinguish parameter and constant references from their declarations, functions from methods, type annotations from inherited classes, and the kinds of declaration and control keywords. They come from the semantic token and the scope stack; this also identifies the Rust parameter declaration. Checks share a line only when these contexts are the same too.
- **A pair** of syntax categories gives the two contexts compared: once when every vision compares the same ones, otherwise in each cell. The sentence “have the same color” names these contexts too, including when a shared rule sets the color. This sentence describes the original colors and the contexts selected in normal vision; a simulation can select another closest pair. When no rule colors the two contexts compared, but a rule colors other contexts of these categories, the review names the contexts compared rather than saying that no rule colors the categories. It says “no rule colors them in any of the contexts measured” only when that is true.
- **An exception** for a check or a pair of the syntax says how many contexts, or pairs of contexts, it covers, and which ones are below the minimum: “`Token: function` (2.55, minimum 4.5; it covers 15 syntax contexts, 4 of them below the minimum: function declarations and method declarations in TypeScript and JavaScript (2.55:1)): …”.
- **The other roles** (declaration keywords, function calls, type references, declarations of variables, constants and parameters) are in “Additional observations” when two of them, or one of them and a main role, are below the minimum in some vision with colors that the pairs of the main roles do not compare already. Information only.
- **The method** says which languages and roles were measured, that the semantic colors are those of TypeScript and JavaScript only, that Python variables passed as arguments of a call are not covered, and, for an extension that injects a grammar (`injectTo`) into a measured language, that the audit does not apply it. A theme file audited alone has no `package.json`: the review then says nothing about injected grammars.

Strict mode keeps one scope for each category, and the review of version 0.2.2 for the syntax.

## Transparent backgrounds

The method names an approximation that applies in both modes: a transparent status bar item background is composed on `editor.background`, rather than the status bar. The audit does not render the window. A transparent side bar, panel or terminal has limitations too ([the checks](checks.md#how-a-check-is-measured)); moving a view, highlighting a line or selecting text can change what is behind a color.

## Sharing it

A review has the names of the themes, files and extension. A file inside what was audited keeps its path there, and any other file keeps its last name only: the review leaves out the folders of the computer that ran the audit, such as the home folder or the temporary folder of a `.vsix`.

It is not a check for confidential information. The names that a theme, a rule or a file has, the reasons of a configuration and the messages of warnings and errors are in the review, as inert text. **Read it before you share it**, above all when the theme is not published, and look for names of clients, people or projects.

The other reports do not change: the text, JSON and Markdown reports of the `ci` profile name the files as the command was given them, and can have absolute paths.

It can be long, up to more than 1 MB for an extension with many themes: attach the file instead of pasting it in an issue.

## Getting the same review again

For an unpublished release candidate, version-pinned npm commands and documentation links become usable after that version and its tag are published. Before then, keep and run its source commit.

In a review written by a published version, the links to the method of the audit go to the documentation of that version, not to the latest one. The last part gives its commands, with the version of vscode-theme-audit, the options, and the configuration given with `--config`. A configuration in the extension needs no option. Replace `path/to` with the folder of the files. When two inputs have the same name, each has its own folder in the commands, such as `path/to/input-1`.

| What was audited | In the command | What identifies it |
| --- | --- | --- |
| An extension of Open VSX | `open-vsx:publisher.name@1.2.3`, with the version that was found | The SHA-256 of the `.vsix` that Open VSX serves |
| A `.vsix` file | Its name | The SHA-256 of the file |
| A folder or a theme file | Its name | Nothing: keep the files, or the commit that they come from |

The commands are for a POSIX shell, such as bash or zsh, and quote the names that need it. They were not tested in other shells: Windows PowerShell 5.1 writes a `>` redirection in UTF-16, for example, and cmd.exe needs double quotes and has no `#` comments. A name with a quote or a backtick gives no command, only the options.
