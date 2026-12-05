// How the maintainer report writes where a color and a minimum come from, from the details of a result (src/details.ts).
// A source says only what is certain: a default that reads several keys may keep one of them. Internal.

import { CRITERIA } from './details.ts';
import type { KeySource, Minimum, TracedColor } from './details.ts';
import { markdownText as text } from './presentation.ts';

export const count = (n: number, one: string, many = `${one}s`) => `${String(n)} ${n === 1 ? one : many}`;
/** `a`, `a and b`, `a, b and c`. */
export const list = (items: readonly string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`);
/** A key, a selector, a label or a color as code when nothing in it can end the code or the cell; otherwise as inert text. */
export const code = (value: string) => (/^[\w.+*:#>,()/@ -]+$/.test(value) && value.trim() !== '' ? `\`${value}\`` : text(value));
/**
 * A name or a sentence of a theme as it is, when it has only letters, digits and common punctuation, which Markdown
 * leaves alone; otherwise as inert text. Not for the start of a line: `1. Name` would be a list.
 */
export const prose = (value: string) => (/^(?!\d+[.)])[\p{L}\p{N}][\p{L}\p{N} .,:;()'"+%=?!/-]*$/u.test(value) && !/www\.|\/\/|\bGH-\d/i.test(value) ? value : text(value));
/** The name of a file of the theme, among `files`, where each name is different. */
const fileName = (files: readonly string[], file: number) => code(files[file] ?? '');

// ----- Colors

export function keyOrigin(source: KeySource, files: readonly string[]): string {
  switch (source.origin) {
    case 'theme': {
      const where = source.file === undefined || source.file === 0 ? 'set by the theme' : `set by ${fileName(files, source.file)}, which the theme includes`;
      return source.written === undefined ? where : `${where} as ${text(JSON.stringify(source.written))}, which VS Code reads as another color`;
    }
    case 'default':
    case 'derived': {
      const reads = (source.reads ?? []).filter((read) => read.color !== undefined);
      const from = source.contributed ? 'extension default' : 'VS Code default';
      return reads.length === 0 ? from : `${from}, which reads ${list(reads.map((read) => describe(read, files)))}`;
    }
    case 'none': return 'no color';
    case 'unset': return 'not set by the theme';
  }
}

/** The source of a color, such as `badge.background` (VS Code default). */
export function describe({ source }: TracedColor, files: readonly string[]): string {
  switch (source.kind) {
    case 'key': return `${code(source.key)} (${keyOrigin(source, files)})`;
    case 'token': {
      if (!source.rule) return `no rule for ${code(source.scope)}`;
      const { name, selector, file } = source.rule;
      return `rule ${code(selector)} of \`tokenColors\`${name === undefined ? '' : `, “${prose(name)}”`}${file === undefined || file === 0 ? '' : `, in ${fileName(files, file)}`}`;
    }
    case 'semantic': return `rule ${code(source.selector)} of \`semanticTokenColors\`${source.file === undefined || source.file === 0 ? '' : `, in ${fileName(files, source.file)}`}`;
    case 'fallback': return source.missing.source.kind === 'token'
      ? `${describe(source.missing, files)}, so the text color, ${describe(source.used, files)}`
      : `${describe(source.missing, files)}, so ${source.by === 'vscode' ? 'VS Code shows' : 'the audit reads'} ${describe(source.used, files)}`;
    case 'composed': {
      const under = asked(source.on);
      return `${describe(source.color, files)}, transparent (${code(source.color.color ?? '')}) over ${code(source.on.color ?? 'no color')}${under === undefined ? '' : ` (${code(under)})`}`;
    }
    case 'terminal': return `${describe(source.color, files)}, adjusted by the terminal from ${code(source.color.color ?? '')}`;
    case 'dimmed': {
      const under = asked(source.on);
      return `${describe(source.color, files)}, ${code(source.color.color?.toUpperCase() ?? 'no color')} drawn by VS Code at ${String(source.percent)}% over ${code(source.on.color ?? 'no color')}${under === undefined ? '' : ` (${code(under)})`}`;
    }
  }
}

export const shown = (color: TracedColor, files: readonly string[]) => `${code(color.color?.toUpperCase() ?? 'none')} ${describe(color, files)}`;

/** The key that a check asks for, before any fallback; undefined for the color of a rule. */
export function asked({ source }: TracedColor): string | undefined {
  switch (source.kind) {
    case 'key': return source.key;
    case 'fallback': return asked(source.missing);
    case 'composed':
    case 'dimmed':
    case 'terminal': return asked(source.color);
    default: return undefined;
  }
}

export interface Root {
  id: string;
  name: string;
  key?: KeySource;
}

/**
 * The key or the rule that a color starts from, as far as it is certain: the search stops at a default that reads
 * several keys, which may keep only one of them.
 */
export function root(color: TracedColor): Root {
  const { source } = color;
  switch (source.kind) {
    case 'key': {
      const [only, ...others] = source.reads ?? [];
      return source.origin === 'derived' && only?.color !== undefined && others.length === 0 ? root(only) : { id: `key ${source.key}`, name: code(source.key), key: source };
    }
    case 'token': return source.rule ? { id: `token ${String(source.rule.index)}`, name: `rule ${code(source.rule.selector)} of \`tokenColors\`` } : { id: 'none', name: 'no rule' };
    case 'semantic': return { id: `semantic ${source.selector}`, name: `rule ${code(source.selector)} of \`semanticTokenColors\`` };
    case 'fallback': return root(source.used);
    case 'composed':
    case 'dimmed':
    case 'terminal': return root(source.color);
  }
}

/**
 * Who gives the color measured. `theme`: the theme only, in keys or rules. `default`: defaults of VS Code or of the
 * extension only, which read no color of the theme. `mixed`: both have a part in it, or may have one: a default that
 * reads a color of the theme, among others; a key or a rule that the theme leaves out, whose color comes from another
 * one; a transparent color over another one, or one that VS Code draws partly transparent; a color of the theme that the
 * terminal adjusts.
 */
export function owner({ source }: TracedColor): 'theme' | 'mixed' | 'default' {
  const both = (a: TracedColor, b: TracedColor) => (owner(a) === owner(b) ? owner(a) : 'mixed');
  switch (source.kind) {
    case 'key': return source.origin === 'theme' ? 'theme' : (source.reads ?? []).some((read) => owner(read) !== 'default') ? 'mixed' : 'default';
    case 'token':
    case 'semantic': return 'theme';
    case 'fallback': return owner(source.used) === 'default' ? 'default' : 'mixed';
    case 'composed':
    case 'dimmed': return both(source.color, source.on);
    case 'terminal': return both(source.color, source.on) === 'default' ? 'default' : 'mixed';
  }
}

/** What the maintainers could write to give a color themselves, for each place where it comes from. */
export interface Levers {
  /** Where the theme sets a part of it: `colors`, `tokenColors`, `semanticTokenColors`. */
  set: Set<string>;
  /** It has a key that the theme leaves out. */
  key: boolean;
  /** It is the one of a scope that no rule colors. */
  scope: boolean;
}

export function levers(colors: readonly TracedColor[]): Levers {
  const result: Levers = { set: new Set(), key: false, scope: false };
  const visit = ({ source }: TracedColor): void => {
    switch (source.kind) {
      case 'key':
        if (source.origin === 'theme') result.set.add('`colors`');
        else result.key = true;
        break;
      case 'token':
        if (source.rule) result.set.add('`tokenColors`');
        else result.scope = true;
        break;
      case 'semantic': result.set.add('`semanticTokenColors`'); break;
      case 'fallback':
        visit(source.missing);
        visit(source.used);
        break;
      case 'composed':
      case 'dimmed':
      case 'terminal':
        visit(source.color);
        break;
    }
  };
  colors.forEach(visit);
  return result;
}

/** What each kind of source means for a change, only for the sources that these colors have. */
export function meanings(colors: readonly TracedColor[]): string[] {
  const kinds = new Set<string>();
  const visit = ({ source }: TracedColor): void => {
    switch (source.kind) {
      case 'key':
        kinds.add(source.origin);
        source.reads?.forEach(visit);
        break;
      case 'fallback':
        kinds.add(source.missing.source.kind === 'token' ? 'no rule' : 'fallback');
        visit(source.used);
        break;
      case 'composed':
      case 'dimmed':
      case 'terminal':
        kinds.add(source.kind);
        visit(source.color);
        break;
      default: kinds.add(source.kind);
    }
  };
  colors.forEach(visit);
  const all: [string, string][] = [
    ['theme', '**Set by the theme:** the value is in the theme file, or in a file that it includes.'],
    ['default', '**VS Code default, or extension default:** the theme leaves this key out. A value in its `colors` would be used instead of the default.'],
    ['derived', '**Default that reads other keys:** it may change when they do, but not every key that it reads necessarily counts. A value for the key itself would be used instead.'],
    ['fallback', '**A key with no color:** the color comes from another key. A value for the first one would be used instead.'],
    ['token', '**Rule of `tokenColors`:** the rule that gives this color. It may be less specific than another rule for the same scope.'],
    ['semantic', '**Rule of `semanticTokenColors`:** used when semantic highlighting is on.'],
    ['no rule', '**No rule:** the scope has the text color. A rule of `tokenColors` would give it a color of its own.'],
    ['composed', '**Transparent:** the color measured also depends on the color under it.'],
    ['dimmed', '**Drawn by VS Code at a percentage:** VS Code itself makes this text partly transparent, whatever the theme. The color measured also depends on the color under it, and it has less contrast than the one of the theme.'],
    ['terminal', '**Adjusted by the terminal:** VS Code changes terminal text to reach a contrast of 4.5 by default, a setting that a user can change.'],
  ];
  return all.filter(([kind]) => kinds.has(kind)).map(([, meaning]) => `- ${meaning}`);
}

// ----- Minimums

const CHOICES: Record<Minimum['policy'], string> = { wcag: '', project: 'project choice', strict: 'strict mode rule', information: 'information' };
const RULES: Record<Minimum['policy'], string> = { wcag: '', project: 'project rule', strict: 'strict mode rule', information: 'information' };

/** What a minimum refers to: `WCAG 1.4.3`, `WCAG 1.4.6, project choice`, `project rule`. */
export function reference({ policy, criterion }: Minimum): string {
  if (criterion === undefined) return RULES[policy];
  return policy === 'wcag' ? `WCAG ${criterion}` : `WCAG ${criterion}, ${CHOICES[policy]}`;
}

/** What each minimum is, once for the measures that use it. */
export function minimums(used: ReadonlySet<Minimum>): string[] {
  return [...used].map(({ value, criterion, policy, reason, undocumented }) => {
    const criterionName = criterion === undefined ? undefined : `${criterion} ${CRITERIA[criterion].name}, level ${CRITERIA[criterion].level}`;
    const what = policy === 'wcag' ? `WCAG ${criterionName ?? ''}: ${reason}` : `${criterionName === undefined ? RULES[policy] : `${CHOICES[policy]}, with the value of WCAG ${criterionName}`}: ${reason}`;
    return `- **${String(value)}:** ${what}.${undocumented ? ' No written reason was found for this value.' : ''}`;
  });
}
