// Exact replacements of common review text, also applied to the reference for --compare on any input.
export interface ReviewReplacement {
  why: string;
  before: string;
  after: string;
}

export const REVIEW_REPLACEMENTS: readonly ReviewReplacement[] = [
  {
    why: 'Part 7 (#77, Refs #68): state the editor-background approximation for transparent status bar item backgrounds',
    before: '- **Transparent colors** are composed over the color behind them in their default place. A highlighted line, a selection or a moved view can put another color behind them.',
    after: '- **Transparent colors** are composed over the background chosen by each check. This can be an approximation: transparent status bar item backgrounds are composed over `editor.background`, rather than the status bar. A highlighted line, a selection or a moved view can put another color behind them.',
  },
];

/** Replace one complete line, exactly once. An empty stdout is a fatal error, without a review. */
export function withReviewReplacements(review: string, replacements: readonly ReviewReplacement[] = REVIEW_REPLACEMENTS): string {
  if (review === '') return review;
  const lines = review.split('\n');
  for (const change of replacements) {
    if (change.why.trim() === '' || change.before === '' || change.before === change.after || /[\r\n]/.test(change.before + change.after)) {
      throw new Error('Review text: invalid declaration');
    }
    const found = lines.flatMap((line, at) => line === change.before ? [at] : []);
    const [at] = found;
    if (found.length !== 1 || at === undefined) throw new Error(`Review text: the reference must write this line exactly once (${change.why})`);
    lines[at] = change.after;
  }
  return lines.join('\n');
}

// Declared additions to the strict maintainer review. Validate their entire contents against the complete contrast
// tables before removing them; the rest must still match 0.2.2 byte for byte. This control reads Markdown, never the
// engine or the functions that write the additions.

export interface ReviewAddition {
  kind: 'where-to-start';
  why: string;
}

export const REVIEW_ADDITIONS: readonly ReviewAddition[] = [
  { kind: 'where-to-start', why: 'Part 6 (#76, Refs #68): list failed contrasts with identical composed colors, then link to the existing shared sources' },
];

function require(condition: unknown, why: string): asserts condition {
  if (!condition) throw new Error(`Where to start: ${why}`);
}

/** Labels are code spans, which may contain commas, or inert text whose punctuation is encoded. */
function labels(text: string): string[] {
  const found: string[] = [];
  while (text !== '') {
    const match = /^(`[^`]+`(?: \(fully transparent color\))?|[^`,]+)(?:, |$)/.exec(text);
    require(match, `cannot read labels: ${text}`);
    found.push(match[1] ?? '');
    text = text.slice(match[0].length);
  }
  return found;
}

function section(text: string, title: string, level: string): { start: number; end: number; body: string } | undefined {
  const marker = `\n${level} ${title}\n`;
  const start = text.indexOf(marker);
  if (start < 0) return undefined;
  const from = start + marker.length;
  const next = new RegExp(`\\n#{1,${String(level.length)}} `).exec(text.slice(from));
  const end = next === null ? text.length : from + next.index;
  return { start, end, body: text.slice(from, end) };
}

/** The two exceptional text minimums with no WCAG criterion: black ANSI text and syntax/Git text at 3:1. */
function textMinimum(cell: string, names: readonly string[]): boolean {
  if (/\bWCAG 1\.4\.[36]\b/.test(cell)) return true;
  return names.every((name) => {
    const plain = name.replace(/^`|`$/g, '').replace(/&#(\d+);/g, (_, value: string) => String.fromCodePoint(Number(value)));
    return /^Terminal ANSI (?:Bright)?Black$/.test(plain) || /^(?:Token|Semantic): .+ selected$/.test(plain)
      || /^gitDecoration\.(?:ignoredResourceForeground \/ sideBar\.background|\w+ \/ list\.inactiveSelectionBackground)$/.test(plain);
  });
}

/** Remove only these declared, verified additions. Missing, duplicate, misplaced or inaccurate additions fail. */
export function withoutReviewAdditions(review: string, additions: readonly ReviewAddition[] = REVIEW_ADDITIONS): string {
  if (additions.length === 0) return review;
  require(additions.length === 1 && additions[0]?.kind === 'where-to-start' && additions[0].why.trim() !== '', 'unknown or duplicate declaration');
  return review.replace(/\n(#{2,3}) At a glance\n[\s\S]*?(?=\n#{2,3} At a glance\n|$)/g, (part: string, level: string, offset: number) => {
    const contrast = section(part, 'Contrast opportunities', level);
    require(contrast, 'no complete contrast section');
    const groups = [new Map<string, string[]>(), new Map<string, string[]>()];
    let below = 0;
    let same = 0;
    for (const line of contrast.body.split('\n').filter((line) => line.startsWith('| ') && line.includes('<br>'))) {
      const cells = /^\| (.*?) \| (.*?) \|$/.exec(line);
      require(cells, 'cannot read a contrast row');
      const left = cells[1] ?? '';
      const names = labels(left.split('<br>')[0] ?? '');
      below += names.length;
      const [top = '', under = ''] = (cells[2] ?? '').split('<br>');
      const color = /^`(#[\dA-F]+)` /.exec(top)?.[1];
      const background = /^`(#[\dA-F]+)` /.exec(under)?.[1];
      require(color && background, 'a contrast row has no two composed colors');
      if (color !== background) continue;
      same += names.length;
      const clear = /, transparent \(`#[\dA-F]{3}0`\)|, transparent \(`#[\dA-F]{6}00`\)/i.test(top);
      const group = groups[textMinimum(left, names) ? 0 : 1];
      require(group, 'unknown kind');
      group.set(color, [...(group.get(color) ?? []), ...names.map((name) => `${name}${clear ? ' (fully transparent color)' : ''}`)]);
    }
    const start = section(part, 'Where to start', level);
    if (below === 0) {
      require(start === undefined, 'a section without a failed contrast');
      return part;
    }
    require(start, 'missing section');
    require(start.end === part.indexOf(`\n${level} What already works well\n`), 'the section must precede What already works well');
    require(start.start === section(part, 'At a glance', level)?.end, 'the section must follow At a glance');
    const count = `${String(below)} contrast ratio${below === 1 ? '' : 's'}`;
    const expected = [same === 0 ? `None of the ${count} below the applied minimum has two identical colors.`
      : `${String(same)} of the ${count} below the applied minimum ${same === 1 ? 'has' : 'have'} two identical colors: the text or the element cannot be seen against what the audit puts behind it.`];
    if (same > 0) {
      expected.push('');
      for (const [i, title] of ['Text', 'Borders, icons and indicators'].entries()) {
        const wanted = groups[i];
        require(wanted, 'unknown kind');
        if (wanted.size === 0) continue;
        const prefix = `- **${title}:** `;
        const lines = start.body.split('\n').filter((line) => line.startsWith(prefix));
        require(lines.length === 1, `missing or duplicate ${title} list`);
        const line = lines[0] ?? '';
        require(line.endsWith('.'), 'unfinished list');
        const seen = new Set<string>();
        for (const group of line.slice(prefix.length, -1).split('; ')) {
          const match = /^(.*), shown in `(#[\dA-F]+)`$/.exec(group);
          require(match, 'unknown color group');
          const color = match[2] ?? '';
          require(!seen.has(color), 'duplicate color group');
          seen.add(color);
          require(JSON.stringify(labels(match[1] ?? '').sort()) === JSON.stringify(wanted.get(color)?.toSorted()), `wrong labels or transparency in ${title}, ${color}`);
        }
        require(seen.size === wanted.size, `missing color group in ${title}`);
        expected.push(line);
      }
    }
    const shared = section(part, 'Before changing a color', `#${level}`);
    const theme = [...review.slice(0, offset).matchAll(/\n<a id="theme-(\d+)"><\/a>/g)].at(-1)?.[1];
    require(level === '##' || theme !== undefined, 'no theme number for the anchor');
    const anchor = `${level === '##' ? '' : `theme-${theme ?? ''}-`}before-changing`;
    if (shared) {
      expected.push('', `For the keys and rules that several results share, see [before changing a color](#${anchor}).`);
      require(part.split(`<a id="${anchor}"></a>`).length === 2, 'missing or duplicate anchor');
      require(part.includes(`\n<a id="${anchor}"></a>\n\n#${level} Before changing a color\n`), 'misplaced anchor');
    }
    require(start.body === `\n${expected.join('\n')}\n`, 'wrong counts, wording, order, link or extra content');
    return (part.slice(0, start.start) + part.slice(start.end)).replace(shared ? `\n<a id="${anchor}"></a>\n` : '\u0000', '');
  });
}
