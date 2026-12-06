// The part of the maintainer report about one theme: what its colors measure, what already reaches the minimums, what is
// below them and where its colors come from. Everything comes from the report and its details (src/details.ts): each
// result keeps its own keys, a common source is given only when the details prove it, and no color is suggested.
// Internal, like src/maintainer.ts.

import { DISTINCT_PAIRS, distinctionArea } from './audit.ts';
import type { Check, Distinction } from './audit.ts';
import { parse } from './color.ts';
import type { SyntaxContext } from './contexts.ts';
import { MINIMUMS } from './details.ts';
import type { Area, AuditDetails, CheckDetails, ContextValue, DistinctionDetails, Minimum, OtherRole, TracedColor } from './details.ts';
import { formatMeasure, pairCounts, wouldFail } from './presentation.ts';
import { asked, code, count, describe, keyOrigin, levers, list, meanings, minimums, owner, prose, reference, root, shown } from './provenance.ts';
import type { Levers, Root } from './provenance.ts';
import type { ThemeReport } from './report.ts';
import { VIEWS } from './simulation.ts';
import type { View } from './simulation.ts';

const AREAS: Record<Area, string> = {
  editor: 'Editor', syntax: 'Syntax', terminal: 'Terminal', debug: 'Debug', workbench: 'Interface', git: 'Git', testing: 'Tests', chat: 'Chat', notebook: 'Notebooks',
};
const VIEW_NAMES: Record<View, string> = { normal: 'Normal vision', protan: 'Protanopia, simulated', deutan: 'Deuteranopia, simulated', tritan: 'Tritanopia, simulated' };
const VIEW_LIST = Object.keys(VIEWS) as View[];

// ----- Syntax contexts in words

const LANGUAGES: Record<SyntaxContext['language'], string> = { typescript: 'TypeScript', javascript: 'JavaScript', python: 'Python', rust: 'Rust', go: 'Go' };
const ROLES: Readonly<Record<string, string>> = {
  'keyword control': 'control keywords', 'keyword declaration': 'declaration keywords', 'function declaration': 'function declarations',
  'function call': 'function calls', 'class declaration': 'class declarations', 'class reference': 'type references',
  'variable declaration': 'variable declarations', 'variable reference': 'variable references', 'string literal': 'string literals',
  'number literal': 'number literals', 'comment line': 'line comments',
};

/** Name the semantic and scope roles, so distinct contexts of one language keep distinct words. */
function contextWord({ category, role, scopes, semantic, language }: SyntaxContext): string {
  const last = scopes.at(-1) ?? '';
  if (category === 'variable') {
    const parameter = semantic?.type === 'parameter' || last.includes('parameter')
      || (language === 'rust' && role === 'declaration' && scopes.includes('meta.function.definition.rust'));
    const constant = semantic?.modifiers.includes('readonly') === true || last.includes('constant');
    if (parameter || constant) return `${parameter ? 'parameter' : 'constant'} ${role === 'reference' ? 'references' : 'declarations'}`;
  }
  if (category === 'function' && (semantic?.type === 'method' || scopes.includes('meta.member.access.python'))) {
    return role === 'call' ? 'method calls' : 'method declarations';
  }
  if (category === 'class' && role === 'reference') {
    if (last.includes('inherited-class')) return 'inherited classes';
    if (scopes.some((scope) => scope.startsWith('meta.type.annotation'))) return 'type annotations';
  }
  if (category === 'keyword') {
    if (role === 'control') {
      if (last.includes('conditional')) return 'conditional keywords';
      if (last.includes('loop')) return 'loop keywords';
      if (language === 'typescript' || language === 'javascript') return 'control flow keywords';
    } else {
      if (last.includes('function') || last.includes('.fn.')) return 'function declaration keywords';
      if (last.includes('class')) return 'class declaration keywords';
      if (scopes.some((scope) => scope.includes('.struct.'))) return 'struct declaration keywords';
      if (last.includes('.const.') || (language === 'rust' && scopes.length === 2)) return 'constant declaration keywords';
      if (last.includes('keyword.type.')) return 'type declaration keywords';
      return 'variable declaration keywords';
    }
  }
  return ROLES[`${category} ${role}`] ?? role;
}

/** Contexts in words, the languages of the same words together: “function declarations and calls in Rust and Go”. */
function contextList(contexts: readonly SyntaxContext[]): string {
  const words = new Map<string, string[]>();
  for (const context of contexts) {
    const known = words.get(contextWord(context)) ?? [];
    if (!known.includes(LANGUAGES[context.language])) known.push(LANGUAGES[context.language]);
    words.set(contextWord(context), known);
  }
  const groups = new Map<string, string[]>();
  for (const [word, languages] of words) groups.set(list(languages), [...(groups.get(list(languages)) ?? []), word]);
  return [...groups].map(([languages, group]) => `${list(group)} in ${languages}`).join('; ');
}

/** Contexts with their ratio, the lowest first, those of the same ratio together. */
function contextRatios(contexts: readonly ContextValue[], minimum: number): string {
  const groups = new Map<string, SyntaxContext[]>();
  for (const { context, value } of [...contexts].sort((a, b) => a.value - b.value)) {
    const ratio = `${formatMeasure(value, minimum, 2)}:1`;
    groups.set(ratio, [...(groups.get(ratio) ?? []), context]);
  }
  return [...groups].map(([ratio, group]) => `${contextList(group)} (${ratio})`).join('; ');
}

/** A check of a category of the syntax contexts: its weakest context, then the others, when their ratios differ. */
function contextLines(check: Check, details: CheckDetails): string[] {
  const contexts = details.measure === 'contrast' ? details.contexts : undefined;
  if (!contexts || new Set(contexts.map(({ value }) => value)).size < 2) return [];
  const minimum = Number(check.minimum);
  const lowest = contexts.reduce((low, next) => (next.value < low.value ? next : low));
  const others = contexts.filter((entry) => entry !== lowest);
  const below = others.filter(({ value }) => value < minimum);
  const reached = others.filter(({ value }) => value >= minimum);
  return [
    `Lowest: **${LANGUAGES[lowest.context.language]}, ${contextWord(lowest.context)}**`,
    ...(below.length > 0 ? [`Also below the minimum: ${contextRatios(below, minimum)}`] : []),
    ...(reached.length > 0 ? [`At or above the minimum: ${contextRatios(reached, minimum)}`] : []),
  ];
}

/** Two contexts in words: “Python: function calls / variable references”. */
const contextPair = ([a, b]: readonly [SyntaxContext, SyntaxContext]) => `${LANGUAGES[a.language]}: ${contextWord(a)} / ${contextWord(b)}`;

/** A theme of the report, with what the audit knows about it. */
export interface ObservedTheme {
  theme: ThemeReport;
  audit: AuditDetails;
  /** The names of the files of the theme, each different, for the sources of its colors. */
  files: readonly string[];
  strict: boolean;
  /** The CIEDE2000 minimum applied, and the one of the audit. */
  minimum: number;
  reference: number;
}

/** A check with its details, found at the same index. */
interface Observed {
  check: Check;
  details: CheckDetails;
}

type Measured = Observed & { details: CheckDetails & { colors: [TracedColor, TracedColor] } };

const observedChecks = ({ theme, audit }: ObservedTheme): Observed[] => (theme.checks ?? []).flatMap((check, i) => {
  const details = audit.checks[i];
  return details ? [{ check, details }] : [];
});
const measuredAs = (observed: readonly Observed[], measure: 'contrast' | 'difference') => observed.filter((entry): entry is Measured => entry.details.measure === measure);
/** A ratio for information is apart, ignored or not: VS Code dims this text (`MINIMUMS.textDimmed`). */
const isForInformation = ({ check }: Observed) => check.status === 'fail' && check.value !== null && check.information === true;
const isBelow = (entry: Observed) => entry.check.status === 'fail' && entry.check.value !== null && entry.check.ignored === undefined && !isForInformation(entry);
const isIgnored = ({ check }: Observed, strict: boolean) => check.ignored !== undefined && wouldFail(check, strict);

/**
 * The checks of a ratio or of a difference. Measured or not depends on their value only, whatever their status and the
 * exceptions: `measured` is `reached`, `below`, `ignored` and `information`, and the others were not measured, ignored or
 * not. An exception for a check that reaches its minimum, or that is given for information, changes nothing.
 */
function measureCounts(checks: readonly Observed[], strict: boolean) {
  const counts = { total: checks.length, measured: 0, reached: 0, below: 0, ignored: 0, information: 0, notMeasured: 0, ignoredNotMeasured: 0 };
  for (const entry of checks) {
    const ignored = isIgnored(entry, strict);
    if (entry.check.value === null) counts[ignored ? 'ignoredNotMeasured' : 'notMeasured']++;
    else {
      counts.measured++;
      counts[entry.check.status === 'pass' ? 'reached' : isForInformation(entry) ? 'information' : ignored ? 'ignored' : 'below']++;
    }
  }
  return counts;
}

// ----- At a glance

export function* atAGlance(observed: ObservedTheme): Generator<string> {
  const { theme, strict, minimum } = observed;
  const checks = observedChecks(observed);
  const { distinctions = [], achromatopsia = [] } = theme;
  const noColor = strict ? 'not measured: the theme does not set a color' : 'not measured: a color is not resolved within the scope of the audit';
  const row = (name: string, total: number, parts: [number, string][]) => `| ${name} | ${String(total)} | ${parts.filter(([n], i) => n > 0 || i < 2).map(([n, what]) => `${String(n)} ${what}`).join('<br>')} |`;
  yield '| Kind of result | Total | Of which |';
  yield '| --- | ---: | --- |';
  const measures = ({ reached, below, ignored, information, notMeasured, ignoredNotMeasured }: ReturnType<typeof measureCounts>): [number, string][] => [
    [reached, 'at or above the applied minimum'], [below, 'below it'], [ignored, 'below it, ignored by the configuration'],
    [information, 'below it, for information: VS Code dims this text'], [notMeasured, noColor],
    [ignoredNotMeasured, 'not measured, and ignored by the configuration'],
  ];
  const contrast = measureCounts(measuredAs(checks, 'contrast'), strict);
  yield row('Contrast ratios', contrast.total, measures(contrast));
  const difference = measureCounts(measuredAs(checks, 'difference'), strict);
  if (difference.total > 0) yield row('Color differences (strict mode)', difference.total, measures(difference));
  const styles = checks.filter(({ details }) => details.measure === 'style');
  const given = styles.filter(({ check }) => check.status === 'pass').length;
  const ignoredStyles = styles.filter((entry) => isIgnored(entry, strict)).length;
  yield row(strict ? 'Styles (strict mode)' : 'Styles (information)', styles.length, [[given, 'set by the theme'], [styles.length - given - ignoredStyles, 'not set'], [ignoredStyles, 'ignored by the configuration']]);
  const presence = checks.filter(({ details }) => details.measure === 'presence');
  const ignoredPresence = presence.filter((entry) => isIgnored(entry, strict)).length;
  if (presence.length > 0) yield `| Required keys and rules (strict mode) | ${String(presence.length)} | ${String(presence.length - ignoredPresence)} not set by the theme${ignoredPresence > 0 ? `<br>${String(ignoredPresence)} ignored by the configuration` : ''}<br>(only the missing ones are listed) |`;
  const pairs = pairCounts(distinctions, DISTINCT_PAIRS.length);
  yield row('Color pairs', pairs.pairs, [[pairs.distinct, `at or above ${String(minimum)} in every vision`], [pairs.confused, 'below it in at least one'], [pairs.ignored, 'below it, ignored by the configuration'], [pairs.notMeasured, 'not measured, because a color is missing']]);
  if (pairs.results > 0) yield row('Pair × vision results', pairs.results, [[pairs.results - pairs.under - pairs.ignoredResults, `at or above ${String(minimum)}`], [pairs.under, 'below it'], [pairs.ignoredResults, 'below it, ignored by the configuration']]);
  const without = achromatopsia.filter((pair) => pair.deltaE2000 < minimum).length;
  if (achromatopsia.length > 0) yield row('Syntax pairs under simulated achromatopsia (information)', achromatopsia.length, [[achromatopsia.length - without, `at or above ${String(minimum)}`], [without, 'below it']]);
  yield '';
  yield 'Contrast ratios by area:';
  yield '';
  const dimmed = contrast.information > 0;
  yield `| Area | At or above | Below | Below, ignored |${dimmed ? ' Below, for information |' : ''} Not measured |`;
  yield `| --- | ---: | ---: | ---: |${dimmed ? ' ---: |' : ''} ---: |`;
  for (const [area, name] of Object.entries(AREAS)) {
    const { total, measured, reached, below, ignored, information } = measureCounts(measuredAs(checks, 'contrast').filter(({ details }) => details.area === area), strict);
    if (total > 0) yield `| ${name} | ${String(reached)} | ${String(below)} | ${String(ignored)} |${dimmed ? ` ${String(information)} |` : ''} ${String(total - measured)} |`;
  }
}

// ----- Where to start

/** Classify the text by its rule, including text with a project minimum of 3:1. */
const TEXT_MINIMUMS: ReadonlySet<Minimum> = new Set([
  MINIMUMS.text, MINIMUMS.textHighContrast, MINIMUMS.textStrict, MINIMUMS.consoleSelectedText,
  MINIMUMS.ansiBlack, MINIMUMS.syntaxSelected, MINIMUMS.gitIgnored, MINIMUMS.gitSelected,
]);

function fullyTransparent({ color, source }: TracedColor): boolean {
  if (color !== undefined && parse(color).alpha === 0) return true;
  switch (source.kind) {
    case 'composed':
    case 'dimmed':
    case 'terminal': return fullyTransparent(source.color);
    case 'fallback': return fullyTransparent(source.used);
    default: return false;
  }
}

/** A reading aid for identical composed colors, without removing their results from the complete tables. */
export function whereToStart(observed: ObservedTheme, sharedLink?: string): string[] {
  const below = measuredAs(observedChecks(observed), 'contrast').filter(isBelow);
  if (below.length === 0) return [];
  const same = below.filter(({ check: { colors } }) => colors !== undefined && colors[0] === colors[1]);
  const lines: string[] = [];
  if (same.length === 0) lines.push(`None of the ${count(below.length, 'contrast ratio')} below the applied minimum has two identical colors.`);
  else {
    lines.push(`${String(same.length)} of the ${count(below.length, 'contrast ratio')} below the applied minimum ${same.length === 1 ? 'has' : 'have'} two identical colors: the text or the element cannot be seen against what the audit puts behind it.`, '');
    for (const [name, text] of [['Text', true], ['Borders, icons and indicators', false]] as const) {
      const colors = new Map<string, string[]>();
      for (const { check, details } of same.filter(({ details }) => TEXT_MINIMUMS.has(details.minimum) === text)) {
        const color = check.colors?.[0] ?? '';
        colors.set(color, [...(colors.get(color) ?? []), `${code(check.label)}${fullyTransparent(details.colors[0]) ? ' (fully transparent color)' : ''}`]);
      }
      if (colors.size > 0) lines.push(`- **${name}:** ${[...colors].map(([color, labels]) => `${labels.join(', ')}, shown in ${code(color)}`).join('; ')}.`);
    }
  }
  if (sharedLink !== undefined) lines.push('', `For the keys and rules that several results share, see [before changing a color](${sharedLink}).`);
  return lines;
}

// ----- What already works well

/** Measures that everyone looks at, by the keys that they ask for: given only when they reach their minimum. */
const MAIN_MEASURES: readonly [string, string, string][] = [
  ['Editor text', 'editor.foreground', 'editor.background'], ['Terminal text', 'terminal.foreground', 'terminal.background'],
  // General mode measures them on the gutter, and strict mode on the editor
  ['Line numbers', 'editorLineNumber.foreground', 'editorGutter.background'], ['Line numbers', 'editorLineNumber.foreground', 'editor.background'],
  ['Cursor', 'editorCursor.foreground', 'editor.background'], ['Focus indicator', 'focusBorder', 'editor.background'],
];
const PAIR_GROUPS: Partial<Record<Area, string>> = {
  syntax: 'Syntax color distinctions', editor: 'Diagnostic indicators and gutter changes', testing: 'Passed and failed tests', git: 'Git graph lines',
};

export function* whatWorks(observed: ObservedTheme): Generator<string> {
  const { theme, audit, strict, minimum } = observed;
  const contrasts = measuredAs(observedChecks(observed), 'contrast');
  const lines: string[] = [];
  const ratio = ({ check, details }: Measured) => `${formatMeasure(check.value ?? 0, Number(check.minimum), 2)}:1, for a minimum of ${String(check.minimum)}:1 (${minimumReference(check, details.minimum)})`;
  for (const [name, top, under] of MAIN_MEASURES) {
    const found = contrasts.find(({ details: { colors } }) => asked(colors[0]) === top && asked(colors[1]) === under);
    if (found?.check.status === 'pass') lines.push(`- **${name}:** ${ratio(found)}.`);
  }
  const syntax = contrasts.filter(({ details }) => details.area === 'syntax' && asked(details.colors[1]) === 'editor.background');
  const [lowest] = syntax.filter(({ check }) => check.value !== null).sort((a, b) => (a.check.value ?? 0) - (b.check.value ?? 0));
  if (lowest && syntax.every(({ check }) => check.status === 'pass')) {
    // In general mode, a rule may color another context of the category than the lowest one
    const colored = (category?: string) => (theme.syntax ?? []).some((context) => context.category === category && context.origin !== 'default');
    const plain = syntax.filter(({ details }) => details.colors[0].source.kind === 'fallback'
      && !(details.measure === 'contrast' && colored(details.contexts?.[0]?.context.category))).length;
    lines.push(`- **Syntax colors on the editor background:** all ${String(syntax.length)} contrast ratios reach their minimum. The lowest is ${ratio(lowest)}.${plain > 0 ? ` ${plain === syntax.length ? 'All' : String(plain)} of them are measured with the text color, since no rule colors these scopes.` : ''}`);
  }
  // A group of pairs counts only when each of its pairs was measured, and none is below the minimum, even ignored
  for (const [area, name] of Object.entries(PAIR_GROUPS) as [Area, string][]) {
    const expected = DISTINCT_PAIRS.filter(([a]) => distinctionArea(a) === area).length;
    const results = (theme.distinctions ?? []).filter((_, i) => audit.distinctions[i]?.area === area);
    const closest = results.reduce<Distinction | undefined>((min, result) => (min === undefined || result.deltaE2000 < min.deltaE2000 ? result : min), undefined);
    if (!closest || new Set(results.map((result) => result.pair.join('\n'))).size !== expected || results.some((result) => result.status === 'fail')) continue;
    lines.push(`- **${name}:** ${expected === 1 ? 'their CIEDE2000 difference is' : `all ${String(expected)} pairs have a CIEDE2000 difference`} at or above ${String(minimum)}, in normal vision and in each simulation. The smallest is ${formatMeasure(closest.deltaE2000, minimum, 1)}.`);
  }
  const complete = Object.entries(AREAS).filter(([area]) => {
    const { total, reached } = measureCounts(contrasts.filter(({ details }) => details.area === area), strict);
    return total > 0 && reached === total;
  }).map(([, name]) => name);
  if (complete.length > 0) lines.push(`- **Complete areas:** every contrast ratio was measured and reaches its minimum in ${list(complete)}.`);
  if (lines.length === 0) {
    yield 'This section lists only main measures that reach their minimum, and groups where every result was measured and does. There are none here. The results that reach their minimum are counted above.';
    return;
  }
  yield* lines;
  yield '';
  yield 'These results reach the minimums applied by the audit. They do not mean that the theme conforms to WCAG as a whole.';
}

// ----- Contrast opportunities

/** What else has the color of a key, when the name of the key does not say it: next to its results, in both modes. */
const ALSO_SHOWN: Readonly<Record<string, string>> = {
  // debugSession.ts gives it the severity of an information, and replViewer.ts the class of this color
  'debugConsole.infoForeground': 'The standard output of a debugged program has this color too.',
};

/** Where the minimum of a check comes from, and what the configuration replaces. */
function minimumReference(check: Check, minimum: Minimum, unit = ':1'): string {
  return check.minimum === minimum.value ? reference(minimum) : `set by the configuration; the audit uses ${String(minimum.value)}${unit}, ${reference(minimum)}`;
}

/** What maintainers could write for these colors, when it applies to them: never a key of `colors` for the color of a scope. */
function ways({ key, scope }: Levers): string {
  return [...(key ? ['A value in the `colors` of the theme would be used instead of a default.'] : []), ...(scope ? ['A rule of `tokenColors` would give such a scope its own color.'] : [])].join(' ');
}

const SITUATIONS: readonly { title: string; matches: (top: string, under: string) => boolean; text: string; generalNote?: string; step: (sources: Levers) => string }[] = [
  {
    title: 'Theme-defined colors',
    matches: (top, under) => top === 'theme' && under === 'theme',
    text: 'The theme defines both colors.',
    step: (sources) => `consider the lightness of the two colors together. A contrast ratio grows when the lighter color gets lighter, or the darker one darker. These colors are set in ${list([...sources.set])}.`,
  },
  {
    title: 'Theme colors combined with defaults',
    matches: (top, under) => top !== 'default' || under !== 'default',
    text: 'Both the theme and defaults contribute to these measures. For example, a theme color is shown with a default, or a default reads a theme color or is composed over one.',
    generalNote: 'A default can pass a theme color through unchanged.',
    step: (sources) => `check ${[...(sources.key || !sources.scope ? ['whether each default suits the theme color that it is shown with'] : []), ...(sources.scope ? ['whether the text color suits the scopes that no rule colors'] : [])].join(', and ')}. ${ways(sources)}`.trim(),
  },
  {
    title: 'Default-provided colors',
    matches: () => true,
    text: 'The theme defines neither color: defaults of VS Code, or of the extension, provide both. These measures describe what VS Code shows with the theme.',
    step: (sources) => `decide whether the theme is meant to cover these parts of the interface. ${ways(sources)}`.trim(),
  },
];

export function* contrastOpportunities(observed: ObservedTheme, heading: (title: string) => string, anchor?: string): Generator<string> {
  const { files } = observed;
  const contrasts = measuredAs(observedChecks(observed), 'contrast');
  const below = contrasts.filter(isBelow);
  const { measured } = measureCounts(contrasts, observed.strict);
  if (below.length === 0) {
    yield measured === 0 ? 'No contrast ratio was measured, because a color is missing in each of them.' : `None of the ${count(measured, 'measured contrast ratio')} is below the applied minimum.`;
    return;
  }
  yield `${String(below.length)} of the ${count(measured, 'measured contrast ratio')} ${below.length === 1 ? 'is' : 'are'} below the applied minimum. They are grouped by where their two colors come from.`;
  const left = new Set(below);
  for (const { title, matches, text: situation, generalNote, step } of SITUATIONS) {
    const group = [...left].filter(({ details: { colors } }) => matches(owner(colors[0]), owner(colors[1])));
    if (group.length === 0) continue;
    for (const entry of group) left.delete(entry);
    yield '';
    yield heading(`${title} (${String(group.length)})`);
    yield '';
    yield `${situation}${!observed.strict && generalNote !== undefined ? ` ${generalNote}` : ''}`;
    yield '';
    // Two columns only: the names of the keys are long, and a wider table does not fit a page
    yield '| Check and measure | Text or element, then what is behind it |';
    yield '| --- | --- |';
    // Checks share a line when they are the same measure: one value before rounding, one minimum, and the same sources
    const lines = new Map<string, Measured[]>();
    for (const entry of group) {
      const { check, details } = entry;
      const key = JSON.stringify([details.area, check.value, check.minimum, details.minimum, details.colors, contextLines(check, details)]);
      lines.set(key, [...(lines.get(key) ?? []), entry]);
    }
    for (const entries of lines.values()) {
      const [{ check, details } = { check: undefined, details: undefined }] = entries;
      if (!check) continue;
      const also = ALSO_SHOWN[asked(details.colors[0]) ?? ''];
      const measure = [`${AREAS[details.area]}: **${formatMeasure(check.value ?? 0, Number(check.minimum), 2)}:1**, minimum ${String(check.minimum)}:1`, minimumReference(check, details.minimum), ...(also === undefined ? [] : [also]), ...contextLines(check, details)].join('<br>');
      yield `| ${entries.map((entry) => code(entry.check.label)).join(', ')}<br>${measure} | ${shown(details.colors[0], files)}<br>${shown(details.colors[1], files)} |`;
    }
    yield '';
    yield `**Suggested next step:** ${step(levers(group.flatMap(({ details }) => details.colors)))}`;
  }
  yield* sharedSources(below, files, heading, anchor);
}

/** What the minimums and the sources given by the contrast opportunities of these themes mean, once for all of them. */
export function* legend(themes: readonly ObservedTheme[]): Generator<string> {
  const below = themes.flatMap((observed) => measuredAs(observedChecks(observed), 'contrast').filter(isBelow));
  if (below.length === 0) return;
  yield '';
  yield 'The minimums used in the contrast opportunities, before the configuration:';
  yield '';
  yield* minimums(new Set(below.map(({ details }) => details.minimum)));
  yield '';
  yield 'Where their colors come from, and what it means for a change:';
  yield '';
  yield* meanings(below.flatMap(({ details }) => details.colors));
}

/** How many contrast ratios and pairs are below the applied minimum, of those that were measured. */
export function belowOfMeasured(observed: ObservedTheme): { ratios: string; pairs: string } {
  const { measured, below } = measureCounts(measuredAs(observedChecks(observed), 'contrast'), observed.strict);
  const pairs = pairCounts(observed.theme.distinctions ?? [], DISTINCT_PAIRS.length);
  return { ratios: `${String(below)} of ${String(measured)}`, pairs: `${String(pairs.confused)} of ${String(pairs.pairs - pairs.notMeasured)}` };
}

/** The keys and rules that several measures certainly start from, then the same colors that no source links. */
function* sharedSources(below: readonly Measured[], files: readonly string[], heading: (title: string) => string, anchor?: string): Generator<string> {
  const uses = new Map<string, { source: Root; top: number; under: number; through: number }>();
  for (const { details } of below) {
    details.colors.forEach((color, i) => {
      const source = root(color);
      const use = uses.get(source.id) ?? { source, top: 0, under: 0, through: 0 };
      if (i === 0) use.top++;
      else use.under++;
      if (source.key && asked(color) !== source.key.key) use.through++;
      uses.set(source.id, use);
    });
  }
  const shared = [...uses.values()].filter(({ top, under }) => top + under > 1);
  // The same two colors, from sources that differ: nothing says that they go together
  const combinations = new Map<string, { labels: string[]; sources: Set<string> }>();
  for (const { check, details } of below) {
    const key = (check.colors ?? []).map(code).join(' on ');
    const known = combinations.get(key) ?? { labels: [], sources: new Set<string>() };
    known.labels.push(code(check.label));
    known.sources.add(details.colors.map((color) => root(color).id).join('\n'));
    combinations.set(key, known);
  }
  const unlinked = [...combinations].filter(([, { sources }]) => sources.size > 1);
  if (shared.length === 0 && unlinked.length === 0) return;
  yield '';
  if (anchor !== undefined) yield* [`<a id="${anchor}"></a>`, ''];
  yield heading('Before changing a color');
  if (shared.length > 0) {
    yield '';
    yield 'Several of these measures use the same key or rule. Changing it may affect all of them, as well as every other place that uses it, and may not be enough for any of them.';
    yield '';
    for (const { source, top, under, through } of shared) {
      const roles = [...(top > 0 ? [`text or element in ${count(top, 'measure')}`] : []), ...(under > 0 ? [`background in ${count(under, 'measure')}`] : [])];
      yield `- ${source.name}${source.key ? ` (${keyOrigin(source.key, files)})` : ''}: ${roles.join(', ')}${through > 0 ? ` (${through === top + under ? 'always' : `${String(through)} of them`} through another key)` : ''}.`;
    }
  }
  if (unlinked.length > 0) {
    yield '';
    yield 'These checks measure the same two colors, but not all from the same sources, so a change for one may leave the others as they are:';
    yield '';
    for (const [colors, { labels }] of unlinked) yield `- ${colors}: ${labels.join(', ')}.`;
  }
  yield '';
  yield '**Suggested next step:** before changing a shared key or rule, look at the other places that use it. Then check the result in VS Code, in each state of the interface concerned.';
}

// ----- Color distinction observations

interface PairObservation {
  pair: [string, string];
  results: Distinction[];
  /** The details of each result. */
  details: DistinctionDetails[];
}

/** The one source of two syntax categories, when their details prove it; undefined otherwise, even for one color. */
function commonSource({ details, results }: PairObservation): string | undefined {
  // An exception for one vision keeps the pair in the table, with each of its results
  const [x, y] = details[0]?.colors.map((color) => color.source) ?? [];
  if (!x || !y || results.length !== VIEW_LIST.length || results.some((result) => result.ignored !== undefined)) return undefined;
  if (x.kind === 'token' && y.kind === 'token' && x.rule && y.rule && x.rule.index === y.rule.index) return `rule ${String(x.rule.index)}`;
  const uncolored = (source: TracedColor['source']) => source.kind === 'fallback' && source.missing.source.kind === 'token';
  return uncolored(x) && uncolored(y) ? 'no rule' : undefined;
}

export function* distinctionObservations(observed: ObservedTheme): Generator<string> {
  const { theme, audit, files, minimum } = observed;
  const results = theme.distinctions ?? [];
  const changed = minimum === observed.reference ? '' : `, set by the configuration instead of ${String(observed.reference)}`;
  yield `The audit compares ${String(DISTINCT_PAIRS.length)} pairs of colors, and applies a minimum CIEDE2000 difference of ${String(minimum)}${changed}. This threshold is defined by this project: WCAG does not require syntax colors to differ from each other. A simulation is a calculation: it does not show that a person confuses two colors.`;
  const pairs = new Map<string, PairObservation>();
  for (const [i, result] of results.entries()) {
    const details = audit.distinctions[i];
    if (!details) continue;
    const key = result.pair.join('\n');
    const known = pairs.get(key);
    if (known) {
      known.results.push(result);
      known.details.push(details);
    } else pairs.set(key, { pair: result.pair, results: [result], details: [details] });
  }
  if (pairs.size < DISTINCT_PAIRS.length) {
    yield '';
    yield `${count(DISTINCT_PAIRS.length - pairs.size, 'pair')} could not be measured, because one of the two colors is missing. Nothing is known about ${DISTINCT_PAIRS.length - pairs.size === 1 ? 'it' : 'them'}.`;
  }
  if (pairs.size === 0) return;
  yield '';
  yield `| Vision | Simulation models compared | Measured pairs | At or above ${String(minimum)} | Below | Below, ignored |`;
  yield '| --- | --- | ---: | ---: | ---: | ---: |';
  for (const view of VIEW_LIST) {
    const inView = results.filter((result) => result.view === view);
    const models = Object.keys(VIEWS[view]).filter((model) => model !== '');
    yield `| ${VIEW_NAMES[view]} | ${models.length === 0 ? 'none' : models.join(', ')} | ${String(inView.length)} | ${String(inView.filter((r) => r.status === 'pass').length)} | ${String(inView.filter((r) => r.status === 'fail' && r.ignored === undefined).length)} | ${String(inView.filter((r) => r.status === 'fail' && r.ignored !== undefined).length)} |`;
  }
  const below = [...pairs.values()].filter((entry) => entry.results.some((result) => result.status === 'fail' && result.ignored === undefined));
  yield '';
  if (below.length === 0) {
    yield `No measured pair is below ${String(minimum)}${results.some((result) => result.ignored !== undefined && result.status === 'fail') ? ', except those that the configuration ignores' : ''}.`;
    return;
  }
  yield `${count(below.length, 'pair')} ${below.length === 1 ? 'is' : 'are'} below ${String(minimum)} in at least one vision.`;
  const together = new Map<string, PairObservation[]>();
  const alone: PairObservation[] = [];
  for (const entry of below) {
    const source = commonSource(entry);
    if (source === undefined) alone.push(entry);
    else together.set(source, [...(together.get(source) ?? []), entry]);
  }
  for (const group of together.values()) {
    const color = group[0]?.details[0]?.colors[0];
    if (!color) continue;
    const names = [...new Set(group.flatMap(({ pair }) => pair))];
    // In general mode, a rule may color other contexts of these categories: the sentence names those compared
    const contexts = group.flatMap(({ details }) => details[0]?.contexts?.[0]?.contexts ?? []);
    const colored = (theme.syntax ?? []).some(({ category, origin }) => names.includes(category) && origin !== 'default');
    const uncolored = contexts.length === 0 ? 'no rule of `tokenColors` colors them'
      : colored ? `no rule of \`tokenColors\` colors the contexts compared, ${contextList(contexts)}` : 'no rule colors them in any of the contexts measured';
    const why = color.source.kind === 'fallback'
      ? `${uncolored}, so VS Code uses the text color, ${describe(color.source.used, files)}`
      : `they share the ${describe(color, files)}`;
    const where = contexts.length > 0 ? `, for ${contextList(contexts)}` : '';
    yield '';
    yield `- **${list(names)}** have the same color, ${code(color.color?.toUpperCase() ?? '')}${where}: ${why}. Their difference is 0 in normal vision and in each simulation, for ${group.length === 1 ? 'this pair' : `these ${String(group.length)} pairs`}: ${group.map(({ pair }) => code(pair.join(' / '))).join(', ')}.`;
  }
  if (alone.length > 0) {
    yield '';
    yield `The smallest difference of each pair in each vision, with the simulation model that gives it. Those below ${String(minimum)} are in bold.`;
    yield '';
    yield `| Pair and colors | ${VIEW_LIST.map((view) => VIEW_NAMES[view].split(',')[0] ?? '').join(' | ')} |`;
    yield `| --- | ${VIEW_LIST.map(() => '---').join(' | ')} |`;
    for (const { pair, results: views, details } of alone) {
      // A transparent color of a test result can be the closest in another place in another vision
      const colors = new Map<string, string[]>();
      views.forEach((result, i) => {
        const line = (details[i]?.colors ?? []).map((color) => shown(color, files)).join('<br>');
        colors.set(line, [...(colors.get(line) ?? []), VIEW_NAMES[result.view].split(',')[0]?.toLowerCase() ?? '']);
      });
      const sources = colors.size === 1 ? [...colors.keys()] : [...colors].map(([line, visions]) => `In ${list(visions)}:<br>${line}`);
      // The contexts that give the difference, once when they are the same in every vision
      const compared = details.map((detail) => detail.contexts?.[0]?.contexts);
      const same = new Set(compared.map((contexts) => (contexts ? contextPair(contexts) : ''))).size === 1;
      const contexts = (i: number) => compared[i] ? `<br>${contextPair(compared[i])}` : '';
      const cells = VIEW_LIST.map((view) => {
        const result = views.find((r) => r.view === view);
        if (!result) return '—';
        const value = formatMeasure(result.deltaE2000, minimum, 1);
        return `${result.status === 'fail' ? `**${value}**` : value}${result.model === null ? '' : `<br>${result.model}`}${result.status === 'fail' && result.ignored !== undefined ? ' (ignored)' : ''}${same ? '' : contexts(views.indexOf(result))}`;
      });
      yield `| ${code(pair.join(' / '))}<br>${sources.join('<br>')}${same ? contexts(0) : ''} | ${cells.join(' | ')} |`;
    }
  }
  yield '';
  yield '**Suggested next step:** decide which of these color distinctions matter for the design. Where one does, check whether something else already conveys the same information, such as a style, an icon, a position or the syntax itself, and look at the result in VS Code.';
}

// ----- Additional observations

export function* additionalObservations(observed: ObservedTheme): Generator<string> {
  const { theme, files, strict, minimum } = observed;
  const checks = observedChecks(observed);
  const counted = (entry: Observed) => entry.check.ignored === undefined || !isIgnored(entry, strict);
  const item = (title: string, items: readonly string[], end: string, separator = ', ') => (items.length === 0 ? [] : [`- **${title} (${String(items.length)}):** ${items.join(separator)}.${end === '' ? '' : ` ${end}`}`]);
  const lines: string[] = [];
  const styles = checks.filter((entry) => entry.details.measure === 'style' && entry.check.status !== 'pass' && counted(entry));
  lines.push(...item(strict ? 'Styles that strict mode expects, not set by the theme' : 'Styles not set by the theme', styles.map(({ check }) => code(check.label)),
    `WCAG 1.4.1 asks that color is not the only way to convey information. It requires none of these styles: the syntax, or VS Code itself, may already convey it.${strict ? ' Strict mode counts them by a rule of its own.' : ' This is information only.'}`));
  for (const { check, details } of measuredAs(checks, 'difference').filter(isBelow)) {
    lines.push(`- **A color difference that strict mode expects:** ${code(check.label)} has a CIE76 difference of ${formatMeasure(check.value ?? 0, Number(check.minimum), 1)}, for a minimum of ${String(check.minimum)} (${minimumReference(check, details.minimum, '')}), between ${shown(details.colors[0], files)} and ${shown(details.colors[1], files)}. It is not a contrast ratio.`);
  }
  if (strict) lines.push(...notSet(checks, item));
  else {
    const missing = checks.filter(({ check, details }) => check.status === 'missing' && details.measure !== 'style');
    lines.push(...item('Colors not resolved within the scope of the audit', missing.map(({ check }) => code(check.label)), 'Neither the theme, nor VS Code defaults, nor the extension provide them, but a view may choose a color in its own code. This is information only.'));
  }
  const dimmed = measuredAs(checks, 'contrast').filter(isForInformation)
    .map(({ check, details }) => `${code(check.label)} ${formatMeasure(check.value ?? 0, Number(check.minimum), 2)}:1, minimum ${String(check.minimum)}:1 (${shown(details.colors[0], files)})`);
  lines.push(...item('Texts that VS Code dims below the minimum', dimmed, 'VS Code draws these texts partly transparent: at 50%, no color reaches 7:1, and at 60%, no dark text does. This is information only.', '; '));
  const without = (theme.achromatopsia ?? []).filter((pair) => pair.deltaE2000 < minimum);
  lines.push(...item(`Syntax color distinctions below ${String(minimum)} under simulated achromatopsia`, without.map((pair) => `${code(pair.pair.join(' / '))} ${formatMeasure(pair.deltaE2000, minimum, 1)}`), 'Only lightness is compared, which approximates vision without color. This is information only.'));
  lines.push(...item(`Other roles of the syntax colors below ${String(minimum)}`, otherRoles(observed.audit.otherRoles ?? [], minimum), 'The color distinctions compare the main role of each category. This is information only.'));
  const exceptions = [
    ...checks.filter((entry) => isIgnored(entry, strict)).map(({ check, details }) => `  - ${code(check.label)}${check.value === null ? '' : ` (${formatMeasure(check.value, Number(check.minimum), 2)}, minimum ${String(check.minimum)}${covered(check, details)})`}: ${prose(check.ignored ?? '')}`),
    ...ignoredPairs(observed),
  ];
  if (exceptions.length > 0) lines.push(`- **Ignored by the configuration (${String(exceptions.length)}),** with the reason that it gives:`, ...exceptions);
  if (lines.length === 0) yield 'None.';
  yield* lines;
}

/** What an exception for a category of the syntax contexts covers: all its contexts, some of them below the minimum. */
function covered(check: Check, details: CheckDetails): string {
  const contexts = details.measure === 'contrast' ? details.contexts : undefined;
  if (!contexts) return '';
  const below = contexts.filter(({ value }) => value < Number(check.minimum));
  return `; it covers ${count(contexts.length, 'syntax context')}, ${String(below.length)} of them below the minimum${below.length === 0 ? '' : `: ${contextRatios(below, Number(check.minimum))}`}`;
}

function ignoredPairs({ theme, audit, minimum }: ObservedTheme): string[] {
  const pairs = new Map<string, { pair: string; reason: string; views: string[]; compared: Set<string>; below: Map<string, string> }>();
  for (const [i, { pair, view, deltaE2000, status, ignored }] of (theme.distinctions ?? []).entries()) {
    if (status !== 'fail' || ignored === undefined) continue;
    const key = JSON.stringify([pair, ignored]);
    const known = pairs.get(key) ?? { pair: code(pair.join(' / ')), reason: prose(ignored), views: [], compared: new Set<string>(), below: new Map<string, string>() };
    known.views.push(`${VIEW_NAMES[view].split(',')[0]?.toLowerCase() ?? ''} ${formatMeasure(deltaE2000, minimum, 1)}`);
    for (const { contexts, value } of audit.distinctions[i]?.contexts ?? []) {
      // Several scope stacks have the same language and role: count their identities, not their words.
      const identity = JSON.stringify(contexts);
      known.compared.add(identity);
      if (value < minimum) known.below.set(identity, contextPair(contexts));
    }
    pairs.set(key, known);
  }
  return [...pairs.values()].map(({ pair, reason, views, compared, below }) => `  - ${pair} (${views.join(', ')}${compared.size === 0 ? ''
    : `; it covers ${count(compared.size, 'pair')} of syntax contexts, ${String(below.size)} of them below the minimum in these visions${below.size === 0 ? '' : `: ${[...new Set(below.values())].join('; ')}`}`}): ${reason}`);
}

/** The other roles of two categories below the minimum, for information: the lowest of each pair, in its languages. */
function otherRoles(roles: readonly OtherRole[], minimum: number): string[] {
  const pairs = new Map<string, OtherRole[]>();
  for (const role of roles) if (role.value < minimum) pairs.set(role.pair.join(' / '), [...(pairs.get(role.pair.join(' / ')) ?? []), role]);
  return [...pairs].map(([pair, found]) => {
    const words = ({ contexts }: OtherRole) => `${contextWord(contexts[0])} and ${contextWord(contexts[1])}`;
    const lowest = found.reduce((low, next) => (next.value < low.value ? next : low));
    const value = formatMeasure(lowest.value, minimum, 1);
    const languages = new Set(found.filter((role) => role.value === lowest.value && words(role) === words(lowest)
      && role.colors.every((color, i) => color === lowest.colors[i])).map(({ contexts }) => LANGUAGES[contexts[0].language]));
    const [a, b] = lowest.colors;
    return `${code(pair)} ${value} (${list([...languages])}: ${words(lowest)}${a === b ? ` have the same color, ${code(a)}` : `, ${code(a)} and ${code(b)}`})`;
  });
}

/** Strict mode: what the theme does not set, each key, scope and rule once. */
function notSet(checks: readonly Observed[], item: (title: string, items: readonly string[], end: string) => string[]): string[] {
  const keys = new Set<string>();
  const scopes = new Set<string>();
  const selectors = new Set<string>();
  const visit = ({ source, color }: TracedColor): void => {
    if (color !== undefined) return;
    if (source.kind === 'key') keys.add(source.key);
    else if (source.kind === 'token') scopes.add(source.scope);
    else if (source.kind === 'fallback') [source.missing, source.used].forEach(visit);
    else if (source.kind === 'composed') [source.color, source.on].forEach(visit);
  };
  for (const entry of checks) {
    if (entry.check.status !== 'missing' || entry.check.ignored !== undefined) continue;
    if (entry.details.measure === 'presence') {
      if (entry.details.key !== undefined) keys.add(entry.details.key);
      if (entry.details.selector !== undefined) selectors.add(entry.details.selector);
    } else if ('colors' in entry.details) entry.details.colors.forEach(visit);
  }
  const names = (set: ReadonlySet<string>) => [...set].sort().map(code);
  return [
    ...item('Keys that the theme does not set', names(keys), 'Strict mode counts the colors set by the theme, not VS Code defaults. Some checks accept another key instead.'),
    ...item('Scopes that no rule of `tokenColors` colors', names(scopes), ''),
    ...item('Rules of `semanticTokenColors` not set by the theme', names(selectors), ''),
  ];
}
