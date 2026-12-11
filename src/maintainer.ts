// The report of the maintainer profile (`--profile maintainer`): an accessibility review in GitHub Markdown, for the
// maintainers of a theme. It has the results of the same audit as the other reports, in an order made for reading: what
// was reviewed, what reaches the minimums, what is below them and where it comes from, then the method, the technical
// result and how to get the same review. It judges no design, suggests no color, and is never truncated. Internal:
// src/index.ts does not export it, and the JSON report does not change.

import { MIN_DELTA_E_2000, TERMINAL_MINIMUM_CONTRAST } from './audit.ts';
import { DEFAULT_THRESHOLDS } from './config.ts';
import type { ExtensionIdentity, InputDetails, ReportDetails, ThemeDetails } from './details.ts';
import { additionalObservations, atAGlance, belowOfMeasured, contrastOpportunities, distinctionObservations, legend, whatWorks, whereToStart } from './observations.ts';
import type { ObservedTheme } from './observations.ts';
import { baseName, insideOrName, withoutFolders } from './paths.ts';
import { failureParts, markdownText as text } from './presentation.ts';
import { code, count, list, prose } from './provenance.ts';
import { exitCode } from './report.ts';
import type { Report, ThemeReport, VarietyReport } from './report.ts';

const TYPES: Record<string, string> = { vs: 'light', 'vs-dark': 'dark', 'hc-black': 'high contrast dark', 'hc-light': 'high contrast light' };
const themeType = (uiTheme: string) => TYPES[uiTheme] ?? text(uiTheme);
/** Where the minimums come from, as the version that wrote the review documents it: a later one may change them. */
const documentation = (report: Report) => `https://github.com/mickaellherminez/vscode-theme-audit/blob/${isReleased(report) ? `v${report.tool.version}` : 'main'}/docs/checks.md#where-the-minimums-come-from`;

/** Each name once: the second one with the same name has its number after it. */
function different(names: readonly string[], number: (i: number) => string): string[] {
  return names.map((name, i) => (names.indexOf(name) === names.lastIndexOf(name) ? name : `${name} ${number(i)}`));
}

/**
 * The paths of the report, as a maintainer knows them: inside what was audited, without the folders of the computer that
 * ran the audit. A path outside keeps its last name.
 */
class Paths {
  /** The file of each theme, at its place: two inputs can give one file different names. */
  readonly themes: string[] = [];
  /** The files of each theme, at its place, each with its own name. */
  readonly files: string[][] = [];
  private readonly names = new Map<string, string>();

  constructor(report: Report, details: ReportDetails) {
    for (const [i, theme] of report.themes.entries()) {
      const known = details.themes[i];
      const input = details.inputs[known?.input ?? 0];
      const inside = (path: string) => {
        if (input?.kind === 'theme file' || !input) return baseName(path);
        const file = insideOrName(path, input.name);
        // A .vsix has the extension in its own folder
        return input.kind === 'extension folder' ? file : file.replace(/^extension\//, '');
      };
      this.themes.push(inside(theme.file));
      // The last names, or the paths inside the extension when two files have the same one
      const files = (known?.files ?? []).map(inside);
      const last = files.map(baseName);
      this.files.push(different(files.map((file, j) => (last.indexOf(last[j] ?? '') === last.lastIndexOf(last[j] ?? '') ? last[j] ?? '' : file)), (j) => `(file ${String(j + 1)})`));
      for (const path of [theme.file, ...(known?.files ?? []), ...(theme.config === undefined || theme.config === details.config ? [] : [theme.config])]) this.names.set(path, inside(path));
    }
    for (const variety of report.variety) this.names.set(variety.folder, baseName(variety.folder));
    for (const input of details.inputs) if (input.kind !== 'open-vsx') this.names.set(input.name, baseName(input.name));
    if (details.config !== undefined) this.names.set(details.config, baseName(details.config));
  }

  name(path: string): string {
    return this.names.get(path) ?? path;
  }

  /** A message of the report, with the same names, and no other folder. */
  in(message: string): string {
    let result = message;
    for (const [path, name] of [...this.names].sort(([a], [b]) => b.length - a.length)) if (path !== name) result = result.replaceAll(path, name);
    return withoutFolders(result, '');
  }
}

// ----- What was reviewed

/** `publisher.name 1.2.3`, with the parts that the package.json gives. */
function extensionName({ publisher, name, version }: ExtensionIdentity): string {
  return code([[publisher, name].filter((part) => part !== undefined).join('.'), version].filter((part) => part !== undefined && part !== '').join(' '));
}

const INPUTS: Record<InputDetails['kind'], string> = {
  'theme file': 'the theme file', 'extension folder': 'the extension folder', vsix: 'the packaged extension', 'open-vsx': 'the extension of Open VSX',
};

function* identification(report: Report, details: ReportDetails, paths: Paths, observed: readonly (ObservedTheme | undefined)[]): Generator<string> {
  const extensions = [...new Set(details.themes.map(({ extension }) => (extension ? extensionName(extension) : '')))];
  const [only, ...others] = report.themes;
  const single = only !== undefined && others.length === 0;
  const subject = single ? prose(only.label) : extensions.length === 1 && extensions[0] !== undefined && extensions[0] !== '' ? extensions[0] : count(report.themes.length, 'theme');
  yield `# Accessibility review: ${subject}`;
  yield '';
  const [themes, identity, judged] = single ? ['this theme', "the theme's visual identity", 'the theme'] : ['these themes', 'the visual identity of each theme', 'the themes'];
  yield `This review is designed to help the maintainers of ${themes} explore opportunities to improve accessibility while preserving ${identity}.`;
  yield '';
  yield 'It highlights what already works well, measured contrast results, color distinctions that may deserve attention, and the sources of the colors involved.';
  yield '';
  yield `The findings are based on automated measurements and simulations. They are intended to support informed design decisions, not to judge ${judged} or certify ${single ? 'its' : 'their'} accessibility. They ask for no change.`;
  yield '';
  if (single) yield `- **Theme:** ${prose(only.label)}, ${themeType(only.uiTheme)}, in ${code(paths.themes[0] ?? '')}.`;
  yield `- **${extensions.length > 1 ? 'Extensions' : 'Extension'}:** ${list(extensions.map((name) => (name === '' ? 'none (no extension declares this theme)' : name)))}.`;
  yield `- **Source:** ${list(details.inputs.map(({ kind, name }) => `${INPUTS[kind]} ${code(paths.name(name))}`))}.`;
  yield `- **Audited with:** ${isReleased(report) ? '' : 'a development version of '}vscode-theme-audit${isReleased(report) ? ` ${code(report.tool.version)}` : `, after ${code(report.tool.version)},`} and the colors of VS Code ${code(report.vscode.version)}, in ${report.strict ? 'strict' : 'general'} mode, ${configuration(report, details, paths)}.`;
  if (single) return;
  yield '';
  yield '| | Theme | Type | File | Contrast ratios below the minimum | Color pairs below the minimum |';
  yield '| ---: | --- | --- | --- | ---: | ---: |';
  for (const [i, theme] of report.themes.entries()) {
    const known = observed[i];
    const { ratios, pairs } = known ? belowOfMeasured(known) : { ratios: 'cannot be read', pairs: 'cannot be read' };
    yield `| ${String(i + 1)} | [${prose(theme.label)}](#theme-${String(i + 1)}) | ${themeType(theme.uiTheme)} | ${code(paths.themes[i] ?? '')} | ${ratios} | ${pairs} |`;
  }
  yield '';
  yield `Both columns count the measured ones only. Each theme has its own section below. The sections after them apply to every theme: ${[...(report.variety.length > 0 ? ['[variety between the themes](#variety)'] : []), '[understanding the findings](#understanding)', '[methodology and limitations](#methodology)', '[technical audit result](#technical)', '[how to reproduce this review](#reproduce)'].join(', ')}.`;
}

function configuration(report: Report, details: ReportDetails, paths: Paths): string {
  const used = [...new Set(report.themes.flatMap(({ config }) => (config === undefined ? [] : [config])))];
  if (used.length === 0) return 'without configuration';
  return `with the configuration ${list(used.map((config) => code(paths.name(config))))}${details.config === undefined ? ' of the extension' : ''}`;
}

// ----- Each theme

function observedTheme(theme: ThemeReport, known: ThemeDetails | undefined, files: readonly string[], report: Report): ObservedTheme | undefined {
  if (!known?.audit) return undefined;
  return { theme, audit: known.audit, files, strict: report.strict, minimum: theme.thresholds?.deltaE2000 ?? report.minimumDeltaE2000, reference: report.minimumDeltaE2000 };
}

function* themePart(theme: ThemeReport, i: number, observed: ObservedTheme | undefined, error: string, single: boolean): Generator<string> {
  const heading = (title: string) => `${single ? '##' : '###'} ${title}`;
  if (!single) {
    yield '';
    yield `<a id="theme-${String(i + 1)}"></a>`;
    yield '';
    yield `## ${String(i + 1)}. ${prose(theme.label)} (${themeType(theme.uiTheme)})`;
  }
  if (!observed) {
    yield '';
    yield `This theme could not be read, so this review has no measure for it: ${text(error)}.`;
    return;
  }
  const anchor = `${single ? '' : `theme-${String(i + 1)}-`}before-changing`;
  const opportunities = [...contrastOpportunities(observed, (title) => `#${heading(title)}`, anchor)];
  const start = whereToStart(observed, opportunities.includes(`<a id="${anchor}"></a>`) ? `#${anchor}` : undefined);
  const sections: [string, Iterable<string>][] = [
    ['At a glance', atAGlance(observed)],
    ...(start.length > 0 ? [['Where to start', start] as [string, Iterable<string>]] : []),
    ['What already works well', whatWorks(observed)],
    ['Contrast opportunities', opportunities],
    ['Color distinction observations', distinctionObservations(observed)],
    ['Additional observations', additionalObservations(observed)],
  ];
  for (const [title, lines] of sections) {
    yield '';
    yield heading(title);
    yield '';
    yield* lines;
  }
}

function* varietyPart(variety: readonly VarietyReport[], paths: Paths): Generator<string> {
  yield 'Strict mode compares the themes of each type in an extension, which must look different from one another: a rule of 365 Day & Night, with CIE76 differences. Its results belong to no single theme.';
  for (const { folder, uiTheme, themes, measures, failures, maxPerFamily } of variety) {
    yield '';
    yield `**${prose(paths.name(folder))}, ${themeType(uiTheme)}: ${count(themes.length, 'theme')} compared.**`;
    yield '';
    yield '| Compared | Minimum | Smallest difference | Between |';
    yield '| --- | ---: | ---: | --- |';
    for (const { measure, threshold, pairs } of measures) {
      const [closest] = pairs;
      yield `| ${code(measure)} | ${threshold === null ? 'information' : String(threshold)} | ${closest ? closest.deltaE.toFixed(1) : '—'} | ${closest ? closest.themes.map((name) => code(paths.name(name))).join(' and ') : '—'} |`;
    }
    yield '';
    yield `At most ${String(maxPerFamily)} themes of a type may share a hue family.`;
    yield '';
    if (failures.length === 0) yield 'Every comparison is at or above its minimum.';
    else yield* failures.map((failure) => `- ${text(paths.in(failure))}`);
  }
}

// ----- How to read it

function* understanding(report: Report, observed: readonly ObservedTheme[]): Generator<string> {
  const { text: textMinimum, nonText, enhancedText } = DEFAULT_THRESHOLDS;
  yield '- **A measure** is a calculation on two colors: a WCAG 2 contrast ratio, from 1:1 to 21:1, or a color difference. It does not depend on the minimum that it is compared with.';
  yield `- **A WCAG reference** is the success criterion whose value the audit uses: ${String(textMinimum)}:1 for text (1.4.3, level AA), ${String(nonText)}:1 for indicators, borders, icons and lines (1.4.11, level AA), ${String(enhancedText)}:1 for enhanced contrast (1.4.6, level AAA). Whether each criterion applies to each part of VS Code was not studied: a measure below one of these values does not establish non-conformance with WCAG.`;
  yield `- **Project-defined thresholds** are not WCAG requirements. Applying ${String(enhancedText)}:1 to the text of high contrast themes is a project choice. The minimums for selections and the CIEDE2000 difference of ${String(report.minimumDeltaE2000)} are project rules, and for some of them, [no written reason was found](${documentation(report)}).`;
  yield '- **A strict mode rule** comes from 365 Day & Night, the themes that this audit was first written for. Strict mode expects more than general mode, including things that only these themes need.';
  yield '- **A configured value** replaces a minimum of the audit in this review. It does not change the measure, and the minimum of the audit is shown next to it.';
  yield '- **Information** never counts in the technical result.';
  yield* legend(observed);
}

function* methodology(report: Report, details: ReportDetails): Generator<string> {
  yield `- **Colors** are resolved statically, from the theme files, following how VS Code ${code(report.vscode.version)} (commit ${code(report.vscode.commit.slice(0, 10))}) reads them, with its defaults and those of the extension. Another version may have other defaults.${report.strict ? ' In strict mode, defaults count only for a few checks.' : ''}`;
  // Strict mode measures the classic layout
  if (!report.strict) {
    yield `- **The interface** is measured as VS Code ${code(report.vscode.version)} shows it by default: with its Modern UI (\`workbench.experimental.modernUI\`), its default tab style and its AI features. The classic layout uses other keys for the tabs, the panel and section titles, the Activity Bar, the unstyled text of the debug console and the background of the Command Center. The Command Center also changes without the AI features. This review does not measure these other displays.`;
  }
  yield '- **Transparent colors** are composed over the background chosen by each check. This can be an approximation: transparent status bar item backgrounds are composed over `editor.background`, rather than the status bar. A highlighted line, a selection or a moved view can put another color behind them.';
  if (report.strict) yield '- **Syntax colors** are those of one representative TextMate scope for each category, and those of the semantic rules. Real code has more scopes, and grammars differ.';
  else {
    yield `- **Syntax colors** of keywords, functions, classes, variables, strings, numbers and comments are measured in TypeScript, JavaScript, Python, Rust and Go, with the scopes that VS Code ${code(report.vscode.version)} gives to common code: control and declaration keywords, function declarations and calls, class declarations and type references, declarations of variables, constants and parameters, variable references, string and number literals, and line comments. Each contrast is that of the weakest of these contexts. Two categories are compared within one language, on their main role: control keywords, function and class declarations, variable references, literals and line comments. Python variables passed as arguments of a call have other scopes, which the measure of Python variables does not cover. Operators, punctuation, tags, attributes, regular expressions, JSON keys and invalid code have one representative scope each. Real code has more scopes, and other grammars give other ones.`;
    yield '- **Semantic colors** are measured for TypeScript and JavaScript only, merged over TextMate as VS Code does when the theme enables them. Extensions for other languages, such as Python, Rust or Go, can add semantic colors, which this review does not measure. Before the language server answers, or when the user turns them off, VS Code shows the TextMate colors. Each rule of `semanticTokenColors` is also measured on its own.';
    const injected = [...new Set(details.themes.flatMap((theme) => theme.injected ?? []))];
    if (injected.length > 0) yield `- **Injected grammars:** the extension injects grammars into ${list(injected.map(code))}. The audit does not apply them: code in these languages can have other scopes, and other colors, than those measured.`;
  }
  if (!report.strict) yield '- **Find matches** have the text color that the theme gives them: `editor.findMatchForeground` for the current one, and `editor.findMatchHighlightForeground` for the others. Without it, VS Code keeps the syntax colors there, and only the text color of the editor is measured, not each syntax color.';
  yield `- **Terminal text** is measured ${report.strict ? 'as the theme sets it, in strict mode' : `after the minimum contrast of VS Code (${String(TERMINAL_MINIMUM_CONTRAST)} by default), also when it is selected. VS Code makes this correction, not the theme: the color of the theme can have less contrast than the one measured`}.`;
  yield '- **Color vision** is simulated with models of dichromacy, the complete forms of color blindness. The models disagree with one another, and the smallest difference counts. The partial forms, which are more common, are not evaluated.';
  yield `- **Project-defined thresholds** are practical. The CIEDE2000 difference of ${String(MIN_DELTA_E_2000)} was chosen from measures on one family of themes, not from a perception study. See [where the minimums come from](${documentation(report)}).`;
  yield '- **Not covered:** testing with people, actual rendering, fonts and antialiasing, user settings, other extensions, and anything that the extension changes when it runs.';
}

// ----- The result of the engine, and how to get it again

function* technical(report: Report, details: ReportDetails, paths: Paths): Generator<string> {
  const exit = exitCode(report);
  const { themes, themesWithFailures, failures, unreadable } = report.summary;
  const parts = failureParts(report);
  yield `The result that the same audit gives to a program, such as a CI job. It counts the results that block under the current policy: those below their applied minimum${report.strict ? ', and what strict mode expects and does not find' : ''}. Exceptions of the configuration and information do not count. It is not a verdict on the quality of ${report.themes.length === 1 ? 'the theme' : 'the themes'}.`;
  yield '';
  yield `- **Status:** ${['PASS', 'FAIL', 'ERROR'][exit] ?? 'ERROR'}, exit code ${String(exit)}, the same for every profile.`;
  yield `- **Themes:** ${String(themes)}, ${String(themesWithFailures)} with failures, ${String(unreadable)} that cannot be read.`;
  yield `- **Failures:** ${String(failures)}${parts.length > 0 ? `: ${parts.join(', ')}` : ''}.`;
  const unread = report.themes.flatMap((theme, i) => (theme.error === undefined ? [] : [`${prose(theme.label)}: ${text(details.themes[i]?.error ?? theme.error)}`]));
  if (unread.length > 0) yield* ['- **Cannot be read:**', ...unread.map((line) => `  - ${line}`)];
  const warnings = [...report.warnings.map((warning) => text(paths.in(warning))), ...report.themes.flatMap((theme) => theme.warnings.map((warning) => `${prose(theme.label)}: ${text(paths.in(warning))}`))];
  if (warnings.length > 0) yield* ['- **Warnings:**', ...warnings.map((line) => `  - ${line}`)];
}

/** A word of a POSIX command; undefined for a name that cannot be written safely in a block of code. */
function shellWord(word: string): string | undefined {
  if (/^[\w@%+=:,./-]+$/.test(word)) return word;
  return /^[^'`\p{C}]+$/u.test(word) ? `'${word}'` : undefined;
}

/**
 * Whether a published version can write this review: none before 0.2.2 has this profile, and a review of the sources
 * before it has the number of the last release.
 */
function isReleased(report: Report): boolean {
  const [major = 0, minor = 0, patch = 0] = report.tool.version.split(/[.+-]/).map(Number);
  return major > 0 || minor > 2 || (minor === 2 && patch >= 2);
}

function* reproduce(report: Report, details: ReportDetails, paths: Paths): Generator<string> {
  const local = details.inputs.filter(({ kind }) => kind !== 'open-vsx');
  // Two files with the same name are in two folders
  const names = details.inputs.map(({ name }) => paths.name(name));
  const place = (i: number) => (names.filter((name) => name === names[i]).length > 1 ? `path/to/input-${String(i + 1)}` : 'path/to');
  const words = [
    ...details.inputs.map(({ kind, name }, i) => (kind === 'open-vsx' ? name : `${place(i)}/${names[i] ?? ''}`)),
    ...(report.strict ? ['--strict'] : []), ...(details.config === undefined ? [] : ['--config', `path/to/${paths.name(details.config)}`]),
  ].map(shellWord);
  const released = isReleased(report);
  if (!released) {
    yield 'This review was written by a development version: no published version has `--profile maintainer` yet. These commands run from the sources of vscode-theme-audit.';
    yield '';
  }
  if (words.every((word) => word !== undefined)) {
    const command = `${released ? `npx vscode-theme-audit@${report.tool.version}` : 'node src/cli.ts'} ${words.join(' ')}`;
    yield '```sh';
    yield `${command} --profile maintainer > review.md`;
    yield `${command} --json > audit.json  # every measure, for a program`;
    yield '```';
    yield '';
    yield `- The commands are written for a POSIX shell, such as bash or zsh. Quotes and redirections can differ in another one, such as PowerShell or cmd.exe.${local.length > 0 ? ' Replace `path/to` with the folder of the files.' : ''}`;
  } else {
    yield `A name in this audit cannot be written safely in a command. Run ${released ? `vscode-theme-audit ${code(report.tool.version)}` : 'the sources of vscode-theme-audit'} on the same files with \`--profile maintainer\`${report.strict ? ', `--strict`' : ''}${details.config === undefined ? '' : ', the same `--config`'}. \`--json\` instead of \`--profile maintainer\` gives every measure.`;
    yield '';
  }
  for (const [i, { kind, name, sha256 }] of details.inputs.entries()) {
    const shownName = code(kind === 'open-vsx' ? name : place(i) === 'path/to' ? names[i] ?? '' : `input-${String(i + 1)}/${names[i] ?? ''}`);
    if (kind === 'vsix') yield `- ${shownName}: SHA-256 \`${sha256 ?? ''}\`, which covers the whole \`.vsix\` file.`;
    else if (kind === 'open-vsx') yield `- ${shownName}: SHA-256 \`${sha256 ?? ''}\`, which covers the whole \`.vsix\` file that Open VSX serves for this version.`;
    else yield `- ${shownName}: no fingerprint, because the hash of ${kind === 'theme file' ? 'this file would not cover the files that it includes, or its extension' : 'a folder depends on its content at that time'}. The same files are needed for the same review.`;
  }
  if (report.themes.some(({ config }) => config !== undefined) && details.config === undefined) yield '- The configuration is the `.vscode-theme-audit.json` of the extension, which the command finds by itself.';
  yield '- In the JSON report, the last digits of the measures can differ between versions of Node.js and between systems.';
}

function* lines(report: Report, details: ReportDetails): Generator<string> {
  const paths = new Paths(report, details);
  const single = report.themes.length === 1;
  const observed = report.themes.map((theme, i) => observedTheme(theme, details.themes[i], paths.files[i] ?? [], report));
  yield* identification(report, details, paths, observed);
  for (const [i, theme] of report.themes.entries()) yield* themePart(theme, i, observed[i], details.themes[i]?.error ?? theme.error ?? '', single);
  const sections: [string, string, Iterable<string>][] = [
    ...(report.variety.length > 0 ? [['variety', 'Variety between the themes', varietyPart(report.variety, paths)] as [string, string, Iterable<string>]] : []),
    ['understanding', 'Understanding the findings', understanding(report, observed.filter((theme) => theme !== undefined))],
    ['methodology', 'Methodology and limitations', methodology(report, details)],
    ['technical', 'Technical audit result', technical(report, details, paths)],
    ['reproduce', 'How to reproduce this review', reproduce(report, details, paths)],
  ];
  for (const [id, title, section] of sections) {
    yield '';
    if (!single) yield* [`<a id="${id}"></a>`, ''];
    yield `## ${title}`;
    yield '';
    yield* section;
  }
}

/** The report of the maintainer profile, in GitHub Markdown. */
export function maintainerReport(report: Report, details: ReportDetails): string {
  return `${[...lines(report, details)].join('\n')}\n`;
}
