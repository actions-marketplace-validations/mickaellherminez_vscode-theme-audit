// The table of the syntax contexts (src/contexts.ts): the places of the samples that it comes from, and how it is
// written from what VS Code showed there (test/data/vscode-contexts.json). Then the samples that check it, and the page
// that shows both (docs/syntax-contexts.md). Used by scripts/contexts.ts and by the tests.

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
export const CHECK_RECORD = path('data/vscode-contexts-check.json');
export const CHECK_RESULT = path('data/contexts-check.json');
export const CHECK_LABELS = path('data/contexts-check.txt');

export const readRecording = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Recording;
export const readResult = () => JSON.parse(readFileSync(CHECK_RESULT, 'utf8')) as CheckResult;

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

/** A word of a sample, with its label. A number is one word. `offset` counts the characters before it on its line, without the spaces. */
export interface Labelled { file: string; line: number; offset: number; word: string; label: string }

/** The words of a sample. */
export function wordsOf(file: string, source: string): Omit<Labelled, 'label'>[] {
  return source.split(/\r?\n/).flatMap((text, i) =>
    Array.from(text.matchAll(/\d\w*(?:\.\d\w*)?|\w+/g), (match) => ({ file, line: i + 1, offset: text.slice(0, match.index).replace(/\s+/g, '').length, word: match[0] })));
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

interface Count { words: number; sameStack: number; compared: number; same: number }
/** test/data/contexts-check.json: the check samples, compared with the contexts in each theme of the corpus. */
export interface CheckResult extends Count {
  themes: number;
  /** By category and role. */
  categories: Record<string, Count>;
  languages: Record<string, Count>;
  /** The words that do not have, in some themes, the color of a context with the same category, role and language. */
  exceptions: Exception[];
}
/** `stack` has the scopes, outermost first, then the semantic token after a bar. `themes` counts the themes that differ. */
export interface Exception { category: string; role: string; language: string; words: string[]; stack: string; themes: number }

/**
 * Why a word of the check samples can have another color than the contexts. The first reason that matches is the one
 * of an exception: on its category and role, then on its stack.
 */
export const REASONS: readonly (readonly [RegExp, RegExp, string])[] = [
  [/^variable reference python$/, /^source\.python(?: meta\.\S+)+$/, 'A variable given to a call, in an index or in an f-string. An ordinary variable of Python has no scope of its own, so it has those of the code around it, and many themes color the arguments of a call'],
  [/^variable reference/, /constant\.other\.caps|variable\.other\.constant\.[jt]s/, 'A constant in capital letters, where it is used. It has a scope of its own, which the table only has where a constant is declared'],
  [/^variable reference python$/, /support\.variable\.magic/, 'A special variable of Python, which has a scope of its own'],
  [/^variable reference/, /\| variable\.defaultLibrary/, 'An object of the library, which has scopes or a semantic modifier of its own'],
  [/^variable/, /\| function/, 'A parameter that receives a function: for the language server, it is a function'],
  [/^variable declaration/, /variable\.other\.readwrite/, 'The variable of `catch`, which has no `meta.definition.variable`'],
  [/^variable reference/, /variable\.other\.object/, 'A variable before a dot: the scope is `variable.other.object`'],
  [/^variable reference/, /meta\.array\.literal/, 'A parameter in brackets: these themes color the code around it'],
  [/^class reference/, /variable\.other\.object/, 'A class or an enum before a dot: its scope is the one of a variable, `variable.other.object`. The table has types and base classes'],
  [/^class/, /\| (?:interface|enum|type)\b|entity\.name\.type\.enum\.rust/, 'An interface, an enum or an alias of a type: the scope, the semantic token or both are not those of a class or a struct. A few themes also color the code around it, such as `meta.type.parameters`'],
  [/^class reference python$/, /support\.type\.exception/, 'An exception of the library, which has a scope of its own'],
  [/^class reference python$/, /^source\.python$/, 'A class of the code after `except`: it has no scope of its own, like a variable'],
  [/^class reference go$/, /entity\.name\.function\.support/, 'A conversion to a type: it has the scopes of a function call'],
  [/^(?:class reference|function call)/, /\| \w+\.defaultLibrary/, 'A class or a function of the library, which has a semantic modifier of its own'],
  [/^function call/, /support\.(?:function\.)?builtin/, 'A function of the language, which has a scope of its own'],
  [/^function call/, /entity\.name\.function\.[jt]s$/, 'A function whose type the language server does not know, so it gives no semantic token: the contexts have one'],
  [/^function declaration/, /variable\.other/, 'A variable that receives a function: for the grammar, it is an ordinary variable'],
  [/^keyword declaration go$/, /keyword\.(?:struct|interface)/, '`struct` and `interface`, which have a scope of their own. The table has `type`, which comes before'],
  [/^keyword control/, /keyword\.control\.trycatch/, 'The keywords of errors, whose scope is `keyword.control.trycatch`'],
  [/^keyword control/, /keyword\.control\.switch/, 'The keywords of a `switch`, whose scope is `keyword.control.switch`'],
  [/^keyword declaration python$/, /storage\.type\.function\.lambda/, '`lambda`, which has a scope of its own'],
  [/^keyword declaration/, /meta\.block\.[jt]s meta\.var\.expr\.[jt]s storage\.type/, 'A declaration inside a class or a function: these themes color the code around it'],
  [/^number literal go$/, /keyword\.other\.unit/, 'The `0x` of a hexadecimal number, which has another scope than its digits'],
  [/^string literal/, /string\.(?:template|quoted\.raw)/, 'A string between backquotes, which has a scope of its own'],
];

/** The text of test/data/contexts-check.json, with one exception per line. */
export function resultSource({ exceptions, ...result }: CheckResult): string {
  const lines = exceptions.map((exception) => `    ${JSON.stringify(exception)}`);
  return `${JSON.stringify(result, null, 2).slice(0, -2)},\n  "exceptions": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

/** The reason of an exception. */
export function reasonOf({ category, role, language, stack }: Exception): string {
  const reason = REASONS.find(([where, scopes]) => where.test(`${category} ${role} ${language}`) && scopes.test(stack));
  if (!reason) throw new Error(`No reason for ${category} ${role} ${language}: ${stack}`);
  return reason[2];
}

/** The token that VS Code showed at a place: the only one with this text on this line. */
export function tokenAt(theme: RecordedTheme, file: string, line: number, text: string): RecordedToken {
  const found = (theme.files?.[file] ?? []).filter((place) => place[0] === line && place[2] === text);
  const token = theme.tokens[found[0]?.[3] ?? -1];
  if (found.length !== 1 || !token) throw new Error(`${file}:${String(line)}: ${String(found.length)} places with the text ${text}`);
  return token;
}

/**
 * The token that VS Code showed for a word of a sample. The places of a line are all its characters except the spaces,
 * in order. Their columns are those of the editor, where a tab counts for several.
 */
export function tokenOf(theme: RecordedTheme, { file, line, offset, word }: Omit<Labelled, 'label'>): RecordedToken {
  let end = 0;
  for (const [at, , text, index] of theme.files?.[file] ?? []) {
    if (at !== line) continue;
    end += text.length;
    const token = theme.tokens[index];
    if (offset < end && token) return token;
  }
  throw new Error(`${file}:${String(line)}: ${word} is not in the record`);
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
// In general mode, the audit measures the syntax with it (docs/checks.md#syntax). docs/syntax-contexts.md describes it.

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

const number = (value: number) => value.toLocaleString('en-US');
/** Rounded down, so that a share below 100% is never written 100%. */
const percent = (part: number, whole: number) => `${(Math.floor((part / whole) * 1000) / 10).toFixed(1)}%`;

/** The section of docs/syntax-contexts.md about the check samples. */
function checkSection(check: CheckResult, records: readonly Recording[]): string {
  const labels = checkLabels();
  const code = (text: string) => `\`${text}\``;
  const places = records.map(({ themes }) => themes.reduce((sum, theme) => sum + theme.places, 0));
  const tokens = records.map(({ themes }) => themes.reduce((sum, theme) => sum + theme.tokens.length, 0));
  const row = (name: string, { words, sameStack, compared, same }: Count) =>
    `| ${name} | ${number(words)} | ${number(sameStack)} | ${number(compared)} | ${number(same)} | ${percent(same, compared)} |`;
  const header = (name: string) => `| ${name} | Words | With the exact stack of a context | Comparisons | Same color | Share |\n| --- | ---: | ---: | ---: | ---: | ---: |\n`;
  const left = Object.entries(LEFT_OUT).map(([label, text]) => ({ text, count: labels.filter((item) => item.label === label).length }));
  const reasons = REASONS.map(([, , text]) => {
    const found = check.exceptions.filter((exception) => reasonOf(exception) === text);
    const words = found.map((exception) => `${exception.language} ${[...new Set(exception.words)].map(code).join(', ')}: ${String(exception.themes)}`);
    return { text, words: [...new Set(words)].join('; '), count: found.reduce((sum, exception) => sum + exception.words.length * exception.themes, 0) };
  }).sort((a, b) => b.count - a.count);
  return `## How well they stand for other code

Five other samples check the table ([\`test/data/inspect/check/\`](../test/data/inspect/check/)). They were written after it was frozen, and no context comes from them. [\`contexts-check.txt\`](../test/data/contexts-check.txt) says what each of their ${number(labels.length)} words is, with the rules above. It was written by hand before VS Code showed these samples. ${number(check.words)} words have a category and a role, and the ${number(labels.length - check.words)} others are left out:

${left.sort((a, b) => b.count - a.count).map(({ text, count }) => `- ${String(count)}: ${text}`).join('\n')}

There are two results, which do not say the same thing.

**1. With the exact scopes and semantic token, the package finds the color that VS Code shows, everywhere.** VS Code showed the samples of the table and the check samples with five themes: ${places.map(number).join(' and ')} places, with ${tokens.map(number).join(' and ')} distinct tokens. There is no difference, in the color or in the font style.

**2. ${percent(check.same, check.compared)} of the comparisons give the color of a context.** Each of the ${number(check.words)} words is compared in each of the ${String(check.themes)} themes of the [corpus](../CONTRIBUTING.md#the-corpus): does it have the color of a context with the same category, role and language? The colors are those that the package finds, with the semantic tokens when the theme enables them. ${number(check.same)} of ${number(check.compared)} comparisons say yes. This share is the one of these samples, not of all code. ${number(check.sameStack)} words have exactly the stack of a context, so they cannot differ.

${header('Category and role')}${Object.entries(ROLES).flatMap(([category, roles]) => roles.map((role) => `${category} ${role}`)).map((name) => row(name, check.categories[name] ?? { words: 0, sameStack: 0, compared: 0, same: 0 })).join('\n')}
${row('**All**', check)}

${header('Language')}${LANGUAGES.map((name) => row(name, check.languages[name] ?? { words: 0, sameStack: 0, compared: 0, same: 0 })).join('\n')}

### The exceptions

The ${number(check.compared - check.same)} other comparisons, with their reason. The number after the words is how many themes of the ${String(check.themes)} give them another color. [\`contexts-check.json\`](../test/data/contexts-check.json) has the scopes of each one. The table was not changed to remove any of them.

| Comparisons | Reason | Words, and themes |
| ---: | --- | --- |
${reasons.map(({ text, words, count }) => `| ${number(count)} | ${text} | ${words} |`).join('\n')}
`;
}

/** docs/syntax-contexts.md. */
export function contextsDocument(record: Recording, check: CheckResult, checkRecord: Recording): string {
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

**In general mode, the audit measures the syntax with this table**: each contrast of a category is that of its weakest context, and two categories are compared within one language, on their main role ([the checks](checks.md#syntax)). Strict mode keeps one scope for each category.

No stack of scopes is written by hand. Each one was read in a running VS Code ${record.vscode.version} (commit \`${record.vscode.commit.slice(0, 10)}\`), in its widget *Developer: Inspect Editor Tokens and Scopes*, on the samples of [\`test/data/inspect/contexts/\`](../test/data/inspect/contexts/), with ${String(themes)} themes. \`scripts/contexts.ts\` copies them from this record to \`src/contexts.ts\` and to this page, which is not edited by hand. [CONTRIBUTING.md](../CONTRIBUTING.md#syntax-contexts) describes how to do it again.

${RULES}
## The contexts

Two words with the same scopes and the same semantic token make one context. The semantic tokens come from the language server of VS Code for TypeScript and JavaScript, and apply when the theme enables the semantic colors. VS Code gives none for Python, Rust and Go without another extension.

In Python and Rust, a constant in capital letters has a scope of its own, \`constant.other.caps\`. The table has it where it is declared, with the other constants, and not where it is used: the main role of a variable is an ordinary one.

${tables.join('\n')}
${checkSection(check, [record, checkRecord])}`;
}
