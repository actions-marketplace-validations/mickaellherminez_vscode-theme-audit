// The table of the syntax contexts (src/contexts.ts): the places of the samples that it comes from, and how it is
// written from what VS Code showed there (test/data/vscode-contexts.json). Used by scripts/contexts.ts and by the tests.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { UiTheme } from '../src/theme.ts';

export interface RecordedStyle { foreground: string; bold: boolean; italic: boolean; underline: boolean; strikethrough: boolean }
export interface RecordedToken {
  file: string;
  line: number;
  column: number;
  text: string;
  language: string;
  scopes: string[];
  semantic?: { type: string; modifiers: string[] };
  foreground: string;
  shown: RecordedStyle;
}
export interface RecordedTheme {
  id: string;
  version: string;
  label: string;
  path: string;
  uiTheme: UiTheme;
  /** How many places were read. `tokens` has each distinct token once. */
  places: number;
  tokens: RecordedToken[];
  /** With `--places`, every place of each file: its line, column and text, and the position of its token in `tokens`. */
  files?: Record<string, [number, number, string, number][]>;
}
/** A file of scripts/vscode-inspect.ts. */
export interface Recording { vscode: { version: string; commit: string; platform: string }; themes: RecordedTheme[] }

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));
export const TABLE = path('../src/contexts.ts');
export const DOCUMENT = path('../docs/syntax-contexts.md');
export const CONTEXT_RECORD = path('data/vscode-contexts.json');
export const CONTEXT_SAMPLES = path('data/inspect/contexts');
export const CHECK_SAMPLES = path('data/inspect/check');
export const CHECK_LABELS = path('data/contexts-check.txt');

export const readRecording = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Recording;

/** The category, the role, the line and the word. */
export type Place = [string, string, number, string];

/**
 * The places of the samples (test/data/inspect/contexts/) whose stacks make the table. The roles are the same in the
 * five languages. Two places with the same stack and the same semantic token make one context.
 */
export const CONTEXT_PLACES: Readonly<Record<string, readonly Place[]>> = {
  'contexts.ts': [
    ['keyword', 'control', 28, 'if'], ['keyword', 'control', 31, 'for'], ['keyword', 'control', 21, 'return'],
    ['keyword', 'declaration', 14, 'const'], ['keyword', 'declaration', 15, 'let'], ['keyword', 'declaration', 17, 'function'], ['keyword', 'declaration', 5, 'class'],
    ['function', 'declaration', 17, 'scale'], ['function', 'declaration', 11, 'area'],
    ['function', 'call', 29, 'scale'], ['function', 'call', 34, 'area'],
    ['class', 'declaration', 9, 'Circle'],
    ['class', 'reference', 24, 'Circle'], ['class', 'reference', 9, 'Shape'],
    ['variable', 'declaration', 15, 'total'], ['variable', 'declaration', 14, 'limit'], ['variable', 'declaration', 17, 'value'],
    ['variable', 'reference', 29, 'total'], ['variable', 'reference', 29, 'limit'], ['variable', 'reference', 21, 'value'],
    ['string', 'literal', 29, 'small'], ['number', 'literal', 14, '42'], ['comment', 'line', 1, 'A'],
  ],
  'contexts.js': [
    ['keyword', 'control', 28, 'if'], ['keyword', 'control', 31, 'for'], ['keyword', 'control', 21, 'return'],
    ['keyword', 'declaration', 14, 'const'], ['keyword', 'declaration', 15, 'let'], ['keyword', 'declaration', 17, 'function'], ['keyword', 'declaration', 5, 'class'],
    ['function', 'declaration', 17, 'scale'], ['function', 'declaration', 11, 'area'],
    ['function', 'call', 29, 'scale'], ['function', 'call', 34, 'area'],
    ['class', 'declaration', 9, 'Circle'],
    ['class', 'reference', 9, 'Shape'],
    ['variable', 'declaration', 15, 'total'], ['variable', 'declaration', 14, 'limit'], ['variable', 'declaration', 17, 'value'],
    ['variable', 'reference', 29, 'total'], ['variable', 'reference', 29, 'limit'], ['variable', 'reference', 21, 'value'],
    ['string', 'literal', 29, 'small'], ['number', 'literal', 14, '42'], ['comment', 'line', 1, 'A'],
  ],
  'contexts.py': [
    ['keyword', 'control', 32, 'if'], ['keyword', 'control', 35, 'for'], ['keyword', 'control', 25, 'return'],
    ['keyword', 'declaration', 22, 'def'], ['keyword', 'declaration', 5, 'class'],
    ['function', 'declaration', 22, 'scale'], ['function', 'declaration', 14, 'area'],
    ['function', 'call', 33, 'scale'], ['function', 'call', 39, 'area'],
    ['class', 'declaration', 10, 'Circle'],
    ['class', 'reference', 10, 'Shape'],
    ['variable', 'declaration', 19, 'total'], ['variable', 'declaration', 18, 'LIMIT'], ['variable', 'declaration', 22, 'value'],
    ['variable', 'reference', 32, 'total'], ['variable', 'reference', 25, 'value'],
    ['string', 'literal', 23, 'large'], ['number', 'literal', 18, '42'], ['comment', 'line', 1, 'A'],
  ],
  'contexts.rs': [
    ['keyword', 'control', 34, 'if'], ['keyword', 'control', 37, 'for'], ['keyword', 'control', 19, 'return'],
    ['keyword', 'declaration', 33, 'let'], ['keyword', 'declaration', 15, 'const'], ['keyword', 'declaration', 17, 'fn'], ['keyword', 'declaration', 5, 'struct'],
    ['function', 'declaration', 17, 'scale'], ['function', 'declaration', 10, 'area'],
    ['function', 'call', 35, 'scale'], ['function', 'call', 42, 'area'],
    ['class', 'declaration', 5, 'Circle'],
    ['class', 'reference', 24, 'Circle'],
    ['variable', 'declaration', 33, 'total'], ['variable', 'declaration', 15, 'LIMIT'], ['variable', 'declaration', 17, 'value'],
    ['variable', 'reference', 34, 'total'], ['variable', 'reference', 21, 'value'],
    ['string', 'literal', 29, 'b'], ['number', 'literal', 15, '42'], ['comment', 'line', 1, 'A'],
  ],
  'contexts.go': [
    ['keyword', 'control', 32, 'if'], ['keyword', 'control', 35, 'for'], ['keyword', 'control', 23, 'return'],
    ['keyword', 'declaration', 17, 'var'], ['keyword', 'declaration', 15, 'const'], ['keyword', 'declaration', 19, 'func'], ['keyword', 'declaration', 7, 'type'],
    ['function', 'declaration', 19, 'scale'], ['function', 'declaration', 11, 'Area'],
    ['function', 'call', 33, 'scale'], ['function', 'call', 40, 'Area'],
    ['class', 'declaration', 7, 'Circle'],
    ['class', 'reference', 26, 'Circle'],
    ['variable', 'declaration', 17, 'total'], ['variable', 'declaration', 15, 'limit'], ['variable', 'declaration', 19, 'value'],
    ['variable', 'reference', 32, 'total'], ['variable', 'reference', 23, 'value'],
    ['string', 'literal', 31, 'small'], ['number', 'literal', 15, '42'], ['comment', 'line', 1, 'A'],
  ],
};

/** The roles of each category, the main one first. */
export const ROLES: Readonly<Record<string, readonly string[]>> = {
  keyword: ['control', 'declaration'], function: ['declaration', 'call'], class: ['declaration', 'reference'],
  variable: ['reference', 'declaration'], string: ['literal'], number: ['literal'], comment: ['line'],
};
export const LANGUAGES = ['typescript', 'javascript', 'python', 'rust', 'go'];

/** Why a word of the check samples has no category, as docs/syntax-contexts.md says. */
export const LEFT_OUT: Readonly<Record<string, string>> = {
  import: 'imports and names of modules and packages',
  documentation: 'documentation comments',
  creation: 'object creations',
  same: 'the rest of a string or of a comment, counted by its first word',
  property: 'properties, fields and names of arguments',
  operator: 'words that are operators',
  modifier: 'modifiers',
  'built-in-type': 'types built into the language',
  'built-in-constant': 'constants of the language',
  self: '`this` and `self`',
  'type-parameter': 'type parameters and lifetimes',
  variant: 'variants of an enum',
  macro: 'macros and decorators',
  regex: 'regular expressions',
  sign: 'prefixes, escapes and formats of a string',
  blank: 'the blank name `_`',
};

/** A word of a sample, with its label. A number is one word. */
export interface Labelled { file: string; line: number; column: number; word: string; label: string }

/** The words of a sample: their line, their column (from 1) and their text. */
export function wordsOf(file: string, source: string): Omit<Labelled, 'label'>[] {
  return source.split(/\r?\n/).flatMap((text, i) =>
    Array.from(text.matchAll(/\d\w*(?:\.\d\w*)?|\w+/g), (match) => ({ file, line: i + 1, column: match.index + 1, word: match[0] })));
}

/** The words of the check samples with their labels, which must name every word, in order. */
export function checkLabels(): Labelled[] {
  const result: Labelled[] = [];
  for (const block of readFileSync(CHECK_LABELS, 'utf8').split(/\r?\n\r?\n/).slice(1)) {
    const [file = '', ...lines] = block.trim().split(/\r?\n/);
    const words = wordsOf(file, readFileSync(join(CHECK_SAMPLES, file), 'utf8'));
    const labels = lines.flatMap((line) => {
      const [number, ...items] = line.split(' ');
      return items.map((item) => ({ line: Number(number), word: item.slice(0, item.indexOf(':')), label: item.slice(item.indexOf(':') + 1) }));
    });
    const [written, expected] = [labels, words].map((list) => list.map(({ line, word }) => `${String(line)} ${word}`));
    const wrong = expected?.findIndex((item, i) => item !== written?.[i]) ?? -1;
    if (wrong >= 0 || labels.length !== words.length) throw new Error(`${file}: the labels do not name each word: ${String(expected?.[wrong])}, ${String(written?.[wrong])}`);
    words.forEach((word, i) => result.push({ ...word, label: labels[i]?.label ?? '' }));
  }
  return result;
}

/** The token that VS Code showed at a place: the only one with this text on this line. */
export function tokenAt(theme: RecordedTheme, file: string, line: number, text: string): RecordedToken {
  const found = (theme.files?.[file] ?? []).filter((place) => place[0] === line && place[2] === text);
  const token = theme.tokens[found[0]?.[3] ?? -1];
  if (found.length !== 1 || !token) throw new Error(`${file}:${String(line)}: ${String(found.length)} places with the text ${text}`);
  return token;
}

/** The theme of the record that gives the semantic tokens: VS Code only asks for them when the theme enables them. */
export function semanticTheme(record: Recording): RecordedTheme {
  const theme = record.themes.find(({ tokens }) => tokens.some((token) => token.semantic));
  if (!theme) throw new Error('No theme of the record has semantic tokens');
  return theme;
}

interface Row { category: string; role: string; language: string; scopes: string; semantic: string; words: string[] }

/** The contexts, in the order of ROLES and LANGUAGES, with the words of the samples that gave them. */
export function contextRows(record: Recording): Row[] {
  const theme = semanticTheme(record);
  const rows: Row[] = [];
  for (const [file, places] of Object.entries(CONTEXT_PLACES)) {
    for (const [category, role, line, word] of places) {
      const { language, scopes, semantic } = tokenAt(theme, file, line, word);
      const row = { category, role, language, scopes: scopes.join(' '), semantic: semantic ? [semantic.type, ...semantic.modifiers].join('.') : '' };
      const same = rows.find((other) => Object.entries(row).every(([key, value]) => other[key as keyof typeof row] === value));
      if (same) same.words.push(word);
      else rows.push({ ...row, words: [word] });
    }
  }
  const order = Object.entries(ROLES).flatMap(([category, roles]) => roles.map((role) => `${category} ${role}`));
  const rank = (row: Row) => order.indexOf(`${row.category} ${row.role}`) * LANGUAGES.length + LANGUAGES.indexOf(row.language);
  return rows.sort((a, b) => rank(a) - rank(b));
}

/** The source of src/contexts.ts. */
export function tableSource(record: Recording): string {
  const main = Object.entries(ROLES).map(([category, [role]]) => `${category}: '${String(role)}'`).join(', ');
  const rows = contextRows(record).map(({ category, role, language, scopes, semantic, words }) =>
    `  ['${category}', '${role}', '${language}', '${scopes}'${semantic ? `, '${semantic}'` : ''}], // ${[...new Set(words)].join(', ')}`);
  return `// The syntax contexts: what VS Code ${record.vscode.version} (commit ${record.vscode.commit.slice(0, 10)}) gives to common code, by category, role and language.
// Written by scripts/contexts.ts from a record of the editor (test/data/vscode-contexts.json): do not edit it by hand.
// The audit does not use this table yet. docs/syntax-contexts.md describes it.

/** The main role of each category. */
export const MAIN_ROLES = { ${main} } as const;

export interface SyntaxContext {
  category: keyof typeof MAIN_ROLES;
  role: 'control' | 'declaration' | 'call' | 'reference' | 'literal' | 'line';
  language: 'typescript' | 'javascript' | 'python' | 'rust' | 'go';
  /** The TextMate scopes, outermost first. */
  scopes: readonly string[];
  /** What the language server of VS Code says, over the scopes, when the theme enables the semantic colors. */
  semantic?: { type: string; modifiers: readonly string[] };
}

type Row = [category: SyntaxContext['category'], role: SyntaxContext['role'], language: SyntaxContext['language'], scopes: string, semantic?: string];

// After each context, the words of the samples that it comes from
const ROWS: readonly Row[] = [
${rows.join('\n')}
];

export const SYNTAX_CONTEXTS: readonly SyntaxContext[] = ROWS.map(([category, role, language, scopes, semantic]) => {
  const [type, ...modifiers] = semantic?.split('.') ?? [];
  return { category, role, language, scopes: scopes.split(' '), ...(type === undefined ? {} : { semantic: { type, modifiers } }) };
});
`;
}

/** What decides the role of a word. The check samples, written after the table, follow the same text. */
const RULES = `## What each role is

| Category | Main role | Other role |
| --- | --- | --- |
| keyword | **control**: it chooses, repeats, leaves, waits, handles an error or starts a task, such as \`if\`, \`else\`, \`for\`, \`while\`, \`match\`, \`case\`, \`return\`, \`break\`, \`throw\`, \`raise\`, \`try\`, \`await\`, \`with\`, \`defer\`, \`go\`, \`range\` | declaration: it starts the declaration of a variable, a function or a type, such as \`let\`, \`const\`, \`function\`, \`class\`, \`def\`, \`fn\`, \`struct\`, \`enum\`, \`interface\`, \`func\` |
| function | **declaration**: the name of a function or a method, where it is written. A variable that receives a function (\`const run = () => …\`) is one too | call: that name, where the function is called. A function of the language or of its library (\`len\`, \`parseInt\`) is one too |
| class | **declaration**: the name of a class, or of another type that the code declares (a struct, an enum, an interface, a trait, an alias) | reference: the name of a type where it is used, such as a base class, the type of a parameter or the class of a static method. A type of the library (\`Map\`, \`String\`, \`ValueError\`) is one too |
| variable | **reference**: a variable, a constant or a parameter, where it is used. An object of the library (\`console\`, \`Math\`) is one too | declaration: a variable, a constant or a parameter, where it is declared, also by a loop |
| string, number | **literal**: each string, by the first word of its text, and each number | |
| comment | **line**: each line comment, by the first word of its text, and not its sign (\`//\` or \`#\`), which has one more scope | |

The main role is the one that a comparison between two categories will use.

**Left out, since the color says nothing certain about the category:**

- imports: every word of an import, the names of modules and packages, also where they are used (\`fmt\` in \`fmt.Println\`), and the package clause of Go;
- documentation comments, and the docstrings of Python;
- object creations: in \`new Circle(2)\` or \`Circle{}\`, the name is a class and a creation at the same time. In Python, \`Circle(2)\` has exactly the scopes of a function call, so no theme can tell them apart.

**Left out, since it is none of the seven categories:** properties, fields and the names of arguments; words that are operators (\`in\`, \`of\`, \`as\`, \`and\`, \`or\`, \`not\`, \`is\`, \`new\`, \`typeof\`, \`instanceof\`); modifiers (\`async\`, \`export\`, \`static\`, \`readonly\`, \`pub\`, \`mut\`, \`extends\`, \`implements\`, \`impl\`, \`dyn\`, \`chan\`); the types built into the language (\`number\`, \`int\`, \`u32\`, \`str\`, \`error\`, \`map\`); its constants (\`true\`, \`None\`, \`nil\`, \`null\`); \`this\`, \`self\`, \`super\` and \`constructor\`; type parameters and lifetimes; the variants of an enum, also \`Some\`, \`None\`, \`Ok\` and \`Err\`; macros, decorators, block comments, characters, regular expressions, the blank name \`_\`, and what is not a word.
`;

/** docs/syntax-contexts.md. */
export function contextsDocument(record: Recording): string {
  const rows = contextRows(record);
  const code = (text: string) => `\`${text}\``;
  const tables = Object.entries(ROLES).map(([category, roles]) => {
    const lines = rows.filter((row) => row.category === category).map(({ role, language, words, scopes, semantic }) =>
      `| ${role === roles[0] ? `**${role}**` : role} | ${language} | ${[...new Set(words)].map(code).join(', ')} | ${code(scopes)} | ${semantic && code(semantic)} |`);
    return `### ${category}\n\n| Role | Language | Code | Scopes, outermost first | Semantic token |\n| --- | --- | --- | --- | --- |\n${lines.join('\n')}\n`;
  });
  const themes = record.themes.length;
  return `# Syntax contexts

A theme can give a function one color where it is declared and another one where it is called, or color it in some languages only. This page lists what VS Code ${record.vscode.version} gives to common code in TypeScript, JavaScript, Python, Rust and Go: ${String(rows.length)} contexts, for the seven syntax categories that must stay distinct.

**The audit does not use this table yet.** Today, it measures each category with one scope ([the checks](checks.md#syntax)). Part 5 of [#68](https://github.com/mickaellherminez/vscode-theme-audit/issues/68) changes that.

No stack of scopes is written by hand. Each one was read in a running VS Code ${record.vscode.version} (commit \`${record.vscode.commit.slice(0, 10)}\`), in its widget *Developer: Inspect Editor Tokens and Scopes*, on the samples of [\`test/data/inspect/contexts/\`](../test/data/inspect/contexts/), with ${String(themes)} themes. \`scripts/contexts.ts\` copies them from this record to \`src/contexts.ts\` and to this page, which is not edited by hand. [CONTRIBUTING.md](../CONTRIBUTING.md#syntax-contexts) describes how to do it again.

${RULES}
## The contexts

Two words with the same scopes and the same semantic token make one context. The semantic tokens come from the language server of VS Code for TypeScript and JavaScript, and apply when the theme enables the semantic colors. VS Code gives none for Python, Rust and Go without another extension.

In Python and Rust, a constant in capital letters has a scope of its own, \`constant.other.caps\`. The table has it where it is declared, with the other constants, and not where it is used: the main role of a variable is an ordinary one.

${tables.join('\n')}`;
}
