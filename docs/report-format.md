# The JSON report, format 1

`vscode-theme-audit <themes> --json` prints one JSON document on the standard output. It is described by the schema [`schema/report-v1.schema.json`](../schema/report-v1.schema.json) (JSON Schema 2020-12), published in the package (`node_modules/vscode-theme-audit/schema/report-v1.schema.json` once installed). The API gives the same object: `auditInputs()`, or `auditPaths()` for theme files and folders (see the [README](../README.md#api)).

`--format json` and `--format=json` select the same document; `--json` remains an alias. Text is the default, and `--format markdown` produces a [bounded report for PR comments and job summaries](../README.md#the-markdown-report). These are renderers of the same audit and have the same exit codes. Contradictory format choices fail with code 2. To return to text, remove the format option or use `--format text`. The Markdown renderer does not change JSON format 1.

## Versions

`format` is the version of this format. **Format 1 can gain fields**: read the fields you need and ignore the others. A field removed, renamed or changing meaning gives format 2, with a new schema file, announced in the [CHANGELOG](../CHANGELOG.md). The schema of format 1 refuses unknown fields, so a report of a later 1.x release can fail the schema of an earlier one: validate a report with the schema of the package that wrote it.

The colors are those measured by the audit, with the [composition approximations](checks.md#how-a-check-is-measured), not a capture of the screen.

The numbers are not rounded: round them for display, as the text and Markdown reports do (see [measures in the text and Markdown reports](#measures-in-the-text-and-markdown-reports)). Colors are uppercase, `#RRGGBB`, or `#RRGGBBAA` when transparent.

When the command fails before the audit (a path that does not exist, a folder without themes, an unknown option), it exits with code 2 and prints no JSON: the reason is on the standard error. A theme that cannot be read is still in the report, with its `error`.

## Example

The report of a test theme of this repository, in general mode, with each list cut to one or two entries:

```json
{
  "format": 1,
  "tool": { "name": "vscode-theme-audit", "version": "0.4.0" },
  "vscode": { "version": "1.147.0", "commit": "8a14f0cc1b08d531eb83255ea3764ae22aa932b5" },
  "strict": false,
  "minimumDeltaE2000": 7,
  "warnings": [],
  "themes": [
    {
      "label": "Syntax Low",
      "file": "test/data/syntax/themes/low.json",
      "uiTheme": "vs-dark",
      "warnings": [],
      "summary": { "checks": 261, "failed": 16, "missing": 14, "information": 7, "pairs": 148, "confused": 84, "ignored": 0 },
      "checks": [
        { "label": "Token: variable", "value": 2.3598448918485433, "minimum": 4.5, "status": "fail", "colors": ["#505050", "#101010"], "context": { "language": "python", "role": "declaration" } }
      ],
      "distinctions": [
        { "view": "deutan", "pair": ["function", "variable"], "deltaE2000": 0, "model": "Machado 2009", "cie76": 0, "colors": ["#EEEEEE", "#EEEEEE"], "contexts": [{ "language": "python", "role": "declaration" }, { "language": "python", "role": "reference" }], "status": "fail" }
      ],
      "achromatopsia": [
        { "pair": ["function", "variable"], "deltaE2000": 0, "cie76": 0, "colors": ["#EEEEEE", "#EEEEEE"], "contexts": [{ "language": "python", "role": "declaration" }, { "language": "python", "role": "reference" }] }
      ],
      "syntax": [
        { "category": "variable", "language": "typescript", "role": "reference", "scopes": ["source.ts", "meta.block.ts", "variable.other.readwrite.ts"], "semantic": "variable", "color": "#EEEEEE", "origin": "default" },
        { "category": "variable", "language": "python", "role": "declaration", "scopes": ["source.python", "constant.other.caps.python"], "color": "#505050", "origin": "tokenColors", "selector": "constant.other.caps" }
      ]
    }
  ],
  "variety": [],
  "summary": { "themes": 1, "themesWithFailures": 1, "failures": 100, "unreadable": 0 }
}
```

## The report

| Field | Type | Meaning |
| --- | --- | --- |
| `format` | `1` | The version of this format |
| `tool.name` | `"vscode-theme-audit"` | |
| `tool.version` | string | The version of the package that wrote the report |
| `vscode.version`, `vscode.commit` | string | The release of VS Code whose default colors and rules the audit follows, and its commit (40 hexadecimal digits) |
| `strict` | boolean | Whether the rules of 365 Day & Night were applied (`--strict`) |
| `minimumDeltaE2000` | number | The default CIEDE2000 difference under which two colors that must stay distinct are confused: 7. A configuration can change it for its themes (`thresholds`) |
| `warnings` | string[] | Warnings about the extensions themselves: their `package.json` and the colors they contribute |
| `themes` | object[] | One entry per theme, in the order of the paths, then of `contributes.themes` (see [A theme](#a-theme)) |
| `variety` | object[] | In strict mode, one entry per extension folder given as a path and per theme type with two themes or more (see [Variety](#variety)). Empty otherwise |
| `summary.themes` | integer | Themes audited, unreadable ones included |
| `summary.themesWithFailures` | integer | Themes with at least one failed check or confused pair. A variety failure compares the themes of an extension with each other, so no theme counts it as its own: it counts in `summary.failures`, not here. In strict mode, a report can therefore have failures and 0 themes with failures |
| `summary.failures` | integer | Failed checks, plus confused pairs counted once in each vision where they are confused, plus variety failures. The exit code is `1` when it is not 0 |
| `summary.unreadable` | integer | Themes that cannot be read. The exit code is `2` when it is not 0 |

## A theme

| Field | Type | Meaning |
| --- | --- | --- |
| `label` | string | The name of the theme, as VS Code shows it in the theme picker |
| `file` | string | The theme file, relative to the folder where the command ran. In a `.vsix`, the `.vsix` then the path inside it (`my-theme-1.2.3.vsix/extension/themes/dark.json`); for an Open VSX id, the id with the version found (`open-vsx:publisher.name@1.2.3/extension/themes/dark.json`) |
| `uiTheme` | `"vs"`, `"vs-dark"`, `"hc-black"`, `"hc-light"` | Its type: light, dark, high contrast dark, high contrast light |
| `warnings` | string[] | What VS Code accepts but the author probably did not mean: an invalid color shown in red, a value that is not a color, a file name whose case differs. Not failures |
| `config` | string | Only with a configuration: its file (`.vscode-theme-audit.json` or `--config`) |
| `thresholds` | object | Only when the configuration changes them: `text`, `enhancedText`, `nonText` and `deltaE2000` |
| `error` | string | Only when the theme cannot be read: why. The fields below are then absent |
| `summary.checks` | integer | Number of checks |
| `summary.failed` | integer | Checks that fail (in strict mode, missing colors included), without those that the configuration ignores |
| `summary.missing` | integer | Outside strict mode: colors not resolved within the scope of the audit, for information. Neither the theme, nor the defaults of VS Code, nor the colors of the extension give one; a view may still choose a color in its own code |
| `summary.information` | integer | Checks for information that do not pass, outside strict mode: the styles of WCAG 1.4.1, and the [texts that VS Code dims](checks.md#text-that-vs-code-dims) below their minimum |
| `summary.pairs` | integer | Entries of `distinctions`: each pair of colors that must stay distinct, once in each of the 4 visions |
| `summary.confused` | integer | Entries of `distinctions` that fail: a pair confused in 2 visions counts 2. Ignored pairs are not counted |
| `summary.ignored` | integer | Checks and entries of `distinctions` that fail, but that the configuration ignores |
| `checks` | object[] | Every check (see [A check](#a-check)) |
| `distinctions` | object[] | Every pair in every vision (see [A pair](#a-pair)) |
| `achromatopsia` | object[] | The syntax colors seen without color: information only |
| `syntax` | object[] | In general mode only: each [syntax context](syntax-contexts.md) once, in the order of that table, with its color (see [A syntax context](#a-syntax-context)). Absent in strict mode and when the theme cannot be read |

## A check

| Field | Type | Meaning |
| --- | --- | --- |
| `label` | string | What is checked. [docs/checks.md](checks.md) lists the labels, with their keys |
| `value` | number or `null` | The contrast ratio (1 to 21), or a color difference; `null` for a style or a missing color |
| `minimum` | number or string | The minimum value, or the style expected: `"italic"`, `"bold"`, `"underline"`, `"strikethrough"` |
| `status` | `"pass"`, `"fail"`, `"missing"` | `missing`: a color the check needs is not there, a failure only in strict mode |
| `information` | `true` | Present only on checks measured for information, which are never failures: a style, whose `minimum` is a string, or the contrast of a text that VS Code dims, whose `minimum` is a number and which has a `value` and `colors` like the others |
| `ignored` | string | Present only on checks that the configuration ignores: its reason. They are never failures |
| `colors` | [string, string] | Present when both colors exist: the text and the background as measured, opaque, after a transparent color is composed on what is under it, and after VS Code dims the text when it does |
| `context` | object | In general mode only, on `Token: <category>`, `Token: <category> selected` and `Notebook: token <category> / cell` for keyword, function, string, number, class, comment and variable: the weakest context of the category, whose ratio the check gives, as `{ "language", "role" }`. Absent in high contrast on `… selected`, whose text is `editor.selectionForeground` |

A check is a failure when it has neither `information: true` nor `ignored`, and its `status` is `"fail"` (or `"missing"` in strict mode). This is `isFailure(check, strict)` in the API. The `minimum` of a check is the threshold of the configuration, when it changes the default one.

## A pair

| Field | Type | Meaning |
| --- | --- | --- |
| `view` | `"normal"`, `"protan"`, `"deutan"`, `"tritan"` | The vision: normal, protanopia, deuteranopia, tritanopia |
| `pair` | [string, string] | The two colors to tell apart: syntax categories (`keyword`...), alerts (`error`...), changes (`added`...), tests (`test passed`...) or Git graph lines (`Git graph 1`...) |
| `deltaE2000` | number | The smallest CIEDE2000 difference among the models of this vision |
| `model` | string or `null` | The model that gives it: `"Machado 2009"`, `"Brettel 1997"` or `"Viénot 1999"`; `null` in normal vision |
| `cie76` | number | The CIE76 difference with the same model, for information |
| `colors` | [string, string] | The two colors measured, with the documented background approximations: opaque, a transparent color composed on the background where VS Code draws it ([docs/checks.md](checks.md#colors-that-must-stay-distinct)); for test results, in the place where the pair is the closest. Not simulated: `deltaE2000` is measured again from them with the simulation of `model`. An opaque color is the one that the theme or VS Code gives |
| `contexts` | [object, object] | In general mode only, on a pair of syntax categories: the two contexts, of the main role in the same language, whose difference `deltaE2000` gives, as `{ "language", "role" }` |
| `status` | `"pass"`, `"fail"` | `fail` when `deltaE2000` is under `minimumDeltaE2000`, or under the `deltaE2000` threshold of the configuration |
| `ignored` | string | Present only on pairs that the configuration ignores: its reason. They are never failures |

An entry of `achromatopsia` has `pair`, `deltaE2000`, `cie76` (both measured on the colors seen without color) and `colors` (as they show, like the colors of a pair), and no `status`. In general mode, it also has `contexts`, like a pair.

## A syntax context

In general mode, the field `syntax` of a theme gives the color of each context that the audit measures, so that a script can see which rule colors a language or a role. [docs/checks.md](checks.md#syntax) says how they are measured.

| Field | Type | Meaning |
| --- | --- | --- |
| `category` | `"keyword"`, `"function"`, `"string"`, `"number"`, `"class"`, `"comment"`, `"variable"` | The syntax category |
| `language` | `"typescript"`, `"javascript"`, `"python"`, `"rust"`, `"go"` | The language |
| `role` | `"control"`, `"declaration"`, `"call"`, `"reference"`, `"literal"`, `"line"` | The role of the word in the code ([what each role is](syntax-contexts.md#what-each-role-is)) |
| `scopes` | string[] | The TextMate scopes that VS Code 1.147.0 gives to it, outermost first |
| `semantic` | string | In TypeScript and JavaScript, when the language server of VS Code gives one: the semantic token, its type then its modifiers, separated by dots (`variable.declaration.readonly`). Its color counts only when the theme sets `"semanticHighlighting": true` |
| `color` | string | The color that VS Code gives to the context, before it is composed on a background: `#RRGGBB`, or `#RRGGBBAA` when transparent. The checks and the pairs compose it on their background |
| `origin` | `"tokenColors"`, `"semanticTokenColors"`, `"default"` | Where the color comes from: a rule of `tokenColors`, a rule of `semanticTokenColors`, or neither, and then the text color of the editor |
| `selector` | string | Present when a rule gives the color: its selector (`meta.definition entity.name.function`, `variable.readonly`), its scopes separated by one space. For a semantic fallback rule with several selectors, the one that matches best, the last one on a tie by the report's convention. All selectors of that rule give the same color; VS Code resolves the rule without naming a winning selector inside it |

Each context appears once, in the same order in every theme. The checks and the pairs name a context by its `language` and `role`; several contexts can share them, such as a function and a method, and the check gives the color of the weakest one.

## Variety

Strict mode only: the themes of one type in an extension compared with each other. See [docs/checks.md](checks.md#strict-mode-only).

| Field | Type | Meaning |
| --- | --- | --- |
| `folder` | string | The extension folder |
| `uiTheme` | string | The theme type compared |
| `themes` | string[] | The themes of this type |
| `measures[].measure` | string | A workbench color, or `syntax` for the mean of 6 syntax colors |
| `measures[].threshold` | number or `null` | The CIE76 minimum between two themes; `null` for information |
| `measures[].pairs` | object[] | Every pair of themes, `{ "themes": [a, b], "deltaE": number }`, from the closest to the farthest |
| `measures[].meanDeltaE2000` | number | The mean CIEDE2000 difference, for information |
| `measures[].colorBlindness` | object or `null` | The same pairs with the protan, deutan and tritan simulations of Machado 2009, for information; `null` for a measure without threshold |
| `families` | object | For `editor.background` and `activityBarBadge.background`: the hue family of each theme |
| `maxPerFamily` | integer | The most themes allowed in one family: 3 |
| `missing` | string[] | Themes without a color or a syntax category that a measure needs |
| `failures` | string[] | Each variety failure, as the text report writes it |

## Measures in the text and Markdown reports

The status of a check or a pair always comes from the unrounded value, which the JSON report gives. The text and Markdown reports write a contrast ratio with 2 decimals and a color difference with 1, the same in the variety failures. When rounding would put a value on the other side of its minimum, or make it read as its minimum, they write the fewest more decimals that keep it on its side, up to 6, then the number in full:

| Value | Minimum | Written |
| --- | --- | --- |
| 4.317608… | 4.5 | `4.32` |
| 4.4993977… | 4.5 | `4.499`, not `4.50` |
| 2.9999018… | 3 | `2.9999` |
| 6.952183… (ΔE2000) | 7 | `6.95`, not `7.0` |
| 4.5664 | 4.567 (configured) | `4.566` |

A value that passes is never written under its minimum either: 1.2346 against a configured minimum of 1.2345 is written `1.235`.

## Counts in the text and Markdown reports

The text and Markdown reports count the checks and the pairs of each theme in groups that do not overlap, from the fields of this report. They add no field to it.

| Group of checks | Rule | In this report |
| --- | --- | --- |
| pass | `status` is `"pass"`, including a style that is there and a check whose exception is no longer needed | |
| fail | a failure (`isFailure`); in strict mode, a missing color too, also counted as a color that the theme does not set | `summary.failed` |
| ignored by the configuration | would fail, and has `ignored` | `summary.ignored`, with the ignored pair–vision results |
| styles of WCAG 1.4.1 missing (information) | `information`, `status` `"fail"` and a string as `minimum` | `summary.information`, with the next group |
| texts that VS Code dims below the minimum (information) | `information`, `status` `"fail"` and a number as `minimum` | `summary.information`, with the previous group |
| colors not resolved within the scope of the audit (information) | outside strict mode, `status` `"missing"` | `summary.missing` |

The groups add up to `summary.checks`. A group without any check is not written, except the first two.

The 37 pairs of colors to tell apart (the 21 pairs of the 7 syntax colors, 2 of alerts, 3 of changes, 1 of tests and 10 of Git graph lines, see [docs/checks.md](checks.md#colors-that-must-stay-distinct)) are counted once each:

| Group of pairs | Rule |
| --- | --- |
| distinct in every vision | measured, and every entry of `distinctions` for the pair has `status` `"pass"` |
| confused in at least one vision | an entry with `status` `"fail"` and no `ignored` |
| ignored by the configuration | entries with `status` `"fail"`, all with `ignored` |
| not measured because a color is missing | no entry in `distinctions`: one of its colors is missing, and the pair is neither distinct nor confused |

A pair whose exception covers one vision, but that is confused in another, counts as confused. The pair–vision results are the entries of `distinctions` (`summary.pairs`, each measured pair once in each of the 4 visions); those under the minimum without exception are `summary.confused`, and the report adds how many more an exception covers.

The failures of a report, `summary.failures`, are the failed checks, plus the pair–vision results under the minimum, plus the variety failures in strict mode. The last line of the text report and the line after the result in Markdown give these three parts.

## Reading it in a script

With [jq](https://jqlang.org/), the failed checks of each theme:

```sh
vscode-theme-audit . --json | jq -r '.strict as $strict | .themes[] | .label as $t | .checks[]? | select((.information | not) and (.ignored | not) and (.status == "fail" or ($strict and .status == "missing"))) | "\($t): \(.label) \(.value) < \(.minimum)"'
```

With Node.js:

```js
import { readFileSync } from 'node:fs';

const report = JSON.parse(readFileSync('theme-audit.json', 'utf8'));
if (report.format !== 1) throw new Error(`Unknown report format ${report.format}`);
for (const theme of report.themes) {
  const confused = new Set(theme.distinctions?.filter((d) => d.status === 'fail' && d.ignored === undefined).map((d) => d.pair.join(' / ')));
  console.log(theme.label, theme.summary?.failed ?? 'unreadable', [...confused]);
}
```
