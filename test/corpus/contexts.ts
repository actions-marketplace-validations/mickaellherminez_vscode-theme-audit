// How well the syntax contexts (src/contexts.ts) stand for other code: the colors of the words of the check samples,
// in every theme of the corpus, compared with those of the contexts with the same category, role and language. Used by
// scripts/contexts.ts, which writes test/data/contexts-check.json, and by contexts.test.ts, which compares them.

import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';

import { SYNTAX_CONTEXTS } from '../../src/contexts.ts';
import type { SyntaxContext } from '../../src/contexts.ts';
import { SemanticTokenColors, withSemantic } from '../../src/semantic.ts';
import { extensionThemes, loadTheme } from '../../src/theme.ts';
import { TokenColors } from '../../src/tokens.ts';
import { checkLabels, semanticTheme, tokenOf } from '../contexts.ts';
import type { CheckResult, Recording } from '../contexts.ts';
import { extractVsix, readList, vsixPath } from './corpus.ts';

type Code = Pick<SyntaxContext, 'language' | 'scopes' | 'semantic'>;

/** For each theme of the corpus, the color of a stack of scopes, with its semantic token if the theme enables them. */
export async function corpusColors(temp: string): Promise<((code: Code) => string)[]> {
  const colors: ((code: Code) => string)[] = [];
  for (const extension of readList().extensions) {
    const vsix = vsixPath(extension);
    if (!existsSync(vsix)) throw new Error(`${relative(process.cwd(), vsix)} is missing: run npm run corpus`);
    const folder = join(temp, extension.id);
    await extractVsix(vsix, folder);
    for (const { path, uiTheme } of extensionThemes(folder).themes) {
      const theme = loadTheme(path);
      const textMate = new TokenColors(theme, uiTheme);
      const semantic = new SemanticTokenColors(theme, uiTheme);
      colors.push((code) => withSemantic(textMate.style(code.scopes),
        code.semantic && semantic.enabled ? semantic.style(code.semantic.type, [...code.semantic.modifiers], code.language) : undefined).foreground.toUpperCase());
    }
  }
  return colors;
}

const stack = ({ scopes, semantic }: Code) => [...scopes, ...(semantic ? [`| ${[semantic.type, ...semantic.modifiers].join('.')}`] : [])].join(' ');

/** The words of the check samples with a category, what VS Code gave to them, and where they differ from the contexts. */
export function checkContexts(record: Recording, colors: readonly ((code: Code) => string)[]): CheckResult {
  const theme = semanticTheme(record);
  const groups = new Map<string, { category: string; role: string; language: string; code: Code; words: string[] }>();
  for (const labelled of checkLabels()) {
    const { word, label } = labelled;
    const [category = '', role] = label.split('.');
    if (role === undefined) continue;
    const token = tokenOf(theme, labelled);
    const code = { language: token.language as Code['language'], scopes: token.scopes, ...(token.semantic ? { semantic: token.semantic } : {}) };
    const key = `${label} ${code.language} ${stack(code)}`;
    const group = groups.get(key) ?? { category, role, language: code.language, code, words: [] };
    groups.set(key, group);
    group.words.push(word);
  }
  const result: CheckResult = { themes: colors.length, words: 0, sameStack: 0, compared: 0, same: 0, categories: {}, languages: {}, exceptions: [] };
  for (const { category, role, language, code, words } of groups.values()) {
    const contexts = SYNTAX_CONTEXTS.filter((context) => context.category === category && context.role === role && context.language === language);
    const sameStack = contexts.some((context) => stack(context) === stack(code));
    const different = colors.filter((color) => !contexts.some((context) => color(context) === color(code))).length;
    const count = { words: words.length, sameStack: sameStack ? words.length : 0, compared: words.length * colors.length, same: words.length * (colors.length - different) };
    const none = { words: 0, sameStack: 0, compared: 0, same: 0 };
    const sums = [result, result.categories[`${category} ${role}`] ??= { ...none }, result.languages[language] ??= { ...none }];
    for (const sum of sums) for (const name of ['words', 'sameStack', 'compared', 'same'] as const) sum[name] += count[name];
    if (different) result.exceptions.push({ category, role, language, words, stack: stack(code), themes: different });
  }
  result.exceptions.sort((a, b) => b.themes * b.words.length - a.themes * a.words.length || (a.stack < b.stack ? -1 : 1));
  return result;
}
