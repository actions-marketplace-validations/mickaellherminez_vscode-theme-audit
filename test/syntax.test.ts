// The syntax contexts in the audit (part 5 of #68): in general mode, the colors of keywords, functions, classes,
// variables, strings, numbers and comments are measured in the contexts of src/contexts.ts, in five languages. The
// themes of test/data/syntax are synthetic; two of them are those of #68.

import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import type { Check, SyntaxColor } from '../src/audit.ts';
import { SYNTAX_CONTEXTS } from '../src/contexts.ts';
import type { SyntaxContext } from '../src/contexts.ts';
import { maintainerReport } from '../src/maintainer.ts';
import { auditInputsWithDetails } from '../src/report.ts';
import type { AuditPathOptions, DetailedReport, ThemeReport } from '../src/report.ts';
import { schemaErrors, validateReport } from './report-schema.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FOLDER = 'test/data/syntax';
const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-syntax-'));
after(() => { rmSync(temp, { recursive: true, force: true }); });
let written = 0;

const audit = (paths: string[], options: Partial<AuditPathOptions> = {}) => auditInputsWithDetails(paths, { version: 'test', cwd: ROOT, ...options });
const review = ({ report, details }: DetailedReport) => maintainerReport(report, details);
const general = await audit([FOLDER]);
const strict = await audit([FOLDER], { strict: true });

/** A theme of the fixture, with its details. */
function theme(label: string, { report, details } = general) {
  const i = report.themes.findIndex((entry) => entry.label === label);
  const found = report.themes[i];
  const audited = details.themes[i]?.audit;
  assert.ok(found && audited, label);
  return { theme: found, audit: audited };
}

const check = (entry: ThemeReport, label: string): Check => {
  const found = entry.checks?.find((candidate) => candidate.label === label);
  assert.ok(found, label);
  return found;
};

/** The contexts of a category, with their colors. */
const colors = (entry: ThemeReport, category: SyntaxContext['category']) => (entry.syntax ?? []).filter((context) => context.category === category);
const named = ({ language, role }: SyntaxColor) => `${language} ${role}`;

/** A file of the fixture alone, in a folder without package.json. */
function alone(file: string): string {
  const folder = join(temp, String(written++));
  mkdirSync(folder);
  copyFileSync(join(ROOT, FOLDER, 'themes', file), join(folder, file));
  return join(folder, file);
}

/** An extension in a temporary folder, with one theme and the grammars given. */
function extension(content: object, grammars: object[] = []): string {
  const folder = join(temp, String(written++));
  mkdirSync(join(folder, 'themes'), { recursive: true });
  writeFileSync(join(folder, 'package.json'), JSON.stringify({
    name: 'synthetic', publisher: 'test', version: '1.0.0', engines: { vscode: '^1.90.0' },
    contributes: { themes: [{ label: 'Synthetic', uiTheme: 'vs-dark', path: './themes/theme.json' }], grammars },
  }));
  writeFileSync(join(folder, 'themes', 'theme.json'), JSON.stringify({ type: 'dark', colors: { 'editor.background': '#101010', 'editor.foreground': '#eeeeee' }, ...content }));
  return folder;
}

describe('the themes of #68', () => {
  test('a rule on meta.definition entity.name.function colors the declarations of TypeScript and JavaScript only', () => {
    const { theme: entry } = theme('Syntax Definition');
    const functions = colors(entry, 'function');
    const orange = functions.filter(({ color }) => color === '#FF8800');
    assert.deepEqual(orange.map(named), ['typescript declaration', 'typescript declaration', 'javascript declaration', 'javascript declaration']);
    for (const context of orange) assert.deepEqual([context.origin, context.selector], ['tokenColors', 'meta.definition entity.name.function']);
    // The calls of TypeScript and JavaScript, and the declarations of Python, Rust and Go, keep the text color
    const rest = functions.filter(({ color }) => color !== '#FF8800');
    assert.ok(rest.some(({ language, role }) => language === 'typescript' && role === 'call'));
    assert.deepEqual(new Set(rest.filter(({ role }) => role === 'declaration').map(({ language }) => language)), new Set(['python', 'rust', 'go']));
    for (const context of rest) assert.deepEqual([context.color, context.origin, context.selector], ['#EEEEEE', 'default', undefined]);
    assert.deepEqual(check(entry, 'Token: function').context, { language: 'typescript', role: 'declaration' });
    assert.deepEqual(check(entry, 'Token: function').colors, ['#FF8800', '#101010']);
  });

  test('a rule on source.python entity.name.function colors the declarations of Python, and nothing else', () => {
    const { theme: entry } = theme('Syntax Python');
    const colored = (entry.syntax ?? []).filter(({ origin }) => origin !== 'default');
    assert.deepEqual(colored.map((context) => [context.category, named(context), context.color, context.selector]),
      [['function', 'python declaration', '#FF8800', 'source.python entity.name.function']]);
    assert.deepEqual(check(entry, 'Token: function').context, { language: 'python', role: 'declaration' });
  });

  test('each theme gives each context once, in the order of src/contexts.ts', () => {
    for (const entry of general.report.themes) {
      assert.deepEqual((entry.syntax ?? []).map(({ category, language, role, scopes, semantic }) => ({ category, language, role, scopes, semantic })),
        SYNTAX_CONTEXTS.map(({ category, language, role, scopes, semantic }) => ({ category, language, role, scopes: [...scopes], semantic: semantic && [semantic.type, ...semantic.modifiers].join('.') })));
    }
  });
});

describe('the contrast of a category', () => {
  test('is that of its lowest context, the first one on a tie', () => {
    const { theme: entry, audit: details } = theme('Syntax Low');
    const i = entry.checks?.findIndex(({ label }) => label === 'Token: function') ?? -1;
    const found = details.checks[i];
    assert.ok(found?.measure === 'contrast' && found.contexts);
    const values = found.contexts.map(({ value }) => value);
    const lowest = Math.min(...values);
    // Four declarations have #555555: the check names the first one
    assert.equal(values.filter((value) => value === lowest).length, 4);
    assert.equal(check(entry, 'Token: function').value, lowest);
    assert.deepEqual(check(entry, 'Token: function').context, { language: 'typescript', role: 'declaration' });
    for (const label of ['Token: function selected', 'Notebook: token function / cell']) {
      assert.deepEqual(check(entry, label).context, { language: 'typescript', role: 'declaration' }, label);
    }
  });

  test('takes the transparency of a color into account', () => {
    const { theme: entry } = theme('Syntax Semantic');
    for (const context of colors(entry, 'comment')) assert.deepEqual([context.color, context.origin, context.selector], ['#00000080', 'tokenColors', 'comment']);
    const comment = check(entry, 'Token: comment');
    assert.deepEqual([comment.colors, comment.status], [['#7F7F7F', '#FFFFFF'], 'fail']);
    assert.equal(comment.value?.toFixed(2), '4.00');
    // Each context is composed too: its ratio, which the review gives, is that of the color shown
    const { audit: details } = theme('Syntax Semantic');
    const found = details.checks[entry.checks?.indexOf(comment) ?? -1];
    assert.ok(found?.measure === 'contrast' && found.contexts);
    assert.deepEqual(found.contexts.map(({ value }) => value), found.contexts.map(() => comment.value));
  });

  test('takes a semantic color, and says which rule gives it', () => {
    const { theme: entry } = theme('Syntax Semantic');
    const semantic = (entry.syntax ?? []).filter(({ origin }) => origin === 'semanticTokenColors');
    assert.deepEqual(semantic.map((context) => [named(context), context.semantic, context.color, context.selector]), [
      ['typescript reference', 'variable.readonly', '#AF00DB', 'variable.readonly'],
      ['javascript reference', 'variable.readonly', '#AF00DB', 'variable.readonly'],
      ['typescript declaration', 'variable.declaration.readonly', '#AF00DB', 'variable.readonly'],
      ['javascript declaration', 'variable.declaration.readonly', '#AF00DB', 'variable.readonly'],
    ]);
    // A semantic token that VS Code maps to TextMate scopes takes the rule of tokenColors that matches them
    const inherited = (entry.syntax ?? []).find(({ scopes }) => scopes.includes('entity.other.inherited-class.ts'));
    assert.deepEqual([inherited?.semantic, inherited?.color, inherited?.origin, inherited?.selector], ['class', '#267F99', 'tokenColors', 'entity.name.type']);
    assert.deepEqual(check(entry, 'Token: variable').colors, ['#AF00DB', '#FFFFFF']);
    // Without semanticHighlighting, the same contexts keep their TextMate color
    assert.ok(!(theme('Syntax Low').theme.syntax ?? []).some(({ origin }) => origin === 'semanticTokenColors'));
  });
});

describe('the review', () => {
  const text = review(general);

  test('names the lowest context, and says when it is a constant', () => {
    assert.match(text, /\| `Token: function`<br>Syntax: \*\*2\.55:1\*\*, minimum 4\.5:1<br>WCAG 1\.4\.3<br>Lowest: \*\*TypeScript, function declarations\*\*<br>Also below the minimum: method declarations in TypeScript and JavaScript; function declarations in JavaScript \(2\.55:1\)<br>At or above the minimum: /);
    assert.match(text, /\| `Token: variable`<br>Syntax: \*\*2\.36:1\*\*, minimum 4\.5:1<br>WCAG 1\.4\.3<br>Lowest: \*\*Python, constant declarations\*\*<br>Also below the minimum: constant declarations in Rust \(2\.36:1\); parameter declarations in TypeScript, JavaScript, Python and Go \(2\.55:1\)<br>/);
  });

  test('never says that no rule colors a category that a rule colors in some context', async () => {
    assert.ok(!text.includes('no rule of `tokenColors` colors them'));
    assert.match(text, /no rule of `tokenColors` colors the contexts compared, control keywords and function declarations in Python; conditional keywords in TypeScript; /);
    // A rule brighter than the text: the lowest context of functions has the text color, but a rule colors the category
    const brighter = extension({ tokenColors: [{ scope: 'meta.definition entity.name.function', settings: { foreground: '#ffffff' } }] });
    const output = review(await audit([brighter]));
    assert.ok(output.includes('all 14 contrast ratios reach their minimum. The lowest is 16.40:1, for a minimum of 4.5:1 (WCAG 1.4.3). 13 of them are measured with the text color, since no rule colors these scopes.'));
    assert.match(output, /no rule of `tokenColors` colors the contexts compared/);
  });

  test('says when no rule colors any context', async () => {
    const output = review(await audit([extension({})]));
    assert.match(output, /no rule colors them in any of the contexts measured, so VS Code uses the text color/);
    assert.match(output, /All of them are measured with the text color, since no rule colors these scopes\./);
  });

  test('gives the other roles, for information', () => {
    const { audit: details } = theme('Syntax Low');
    assert.deepEqual(details.otherRoles?.filter(({ value }) => value < 7).map(({ pair, value, colors: pairColors, contexts }) => [pair, value, pairColors, contexts.map(({ language, role }) => `${language} ${role}`)]), [
      // Functions and methods, each with the parameters
      [['function', 'variable'], 0, ['#555555', '#555555'], ['typescript declaration', 'typescript declaration']],
      [['function', 'variable'], 0, ['#555555', '#555555'], ['typescript declaration', 'typescript declaration']],
      [['function', 'variable'], 0, ['#555555', '#555555'], ['javascript declaration', 'javascript declaration']],
      [['function', 'variable'], 0, ['#555555', '#555555'], ['javascript declaration', 'javascript declaration']],
    ]);
    assert.ok(text.includes('- **Other roles of the syntax colors below 7 (1):** `function / variable` 0.0 (TypeScript and JavaScript: function declarations and parameter declarations have the same color, `#555555`). The color distinctions compare the main role of each category. This is information only.'));
  });

  test('does not give one language the colors of another when other roles have the same difference', async () => {
    const result = await audit([extension({ tokenColors: [
      { scope: 'entity.name.function', settings: { foreground: '#0000ff' } },
      { scope: 'source.ts variable', settings: { foreground: '#ff0000' } },
      { scope: 'source.js variable', settings: { foreground: '#00ff00' } },
      { scope: 'source.ts meta.function-call entity.name.function', settings: { foreground: '#ff0000' } },
      { scope: 'source.js meta.function-call entity.name.function', settings: { foreground: '#00ff00' } },
    ] })]);
    const { audit: details } = theme('Synthetic', result);
    const pairs = details.otherRoles?.filter(({ pair, value }) => pair.join('/') === 'function/variable' && value === 0) ?? [];
    assert.ok(pairs.some(({ contexts, colors: pairColors }) => contexts[0].language === 'javascript' && pairColors.every((color) => color === '#00FF00')));
    const output = review(result);
    assert.ok(output.includes('`function / variable` 0.0 (TypeScript: function calls and variable references have the same color, `#FF0000`)'));
    assert.ok(!output.includes('TypeScript, JavaScript and Python: function calls and variable references have the same color, `#FF0000`'));
  });

  test('says how many contexts an exception covers, and which ones are below the minimum', async () => {
    const config = join(temp, `${String(written++)}.json`);
    writeFileSync(config, JSON.stringify({ ignore: [
      { check: 'Token: function', theme: 'Syntax Low', reason: 'Declarations stay dim.' },
      { pair: ['keyword', 'function'], view: 'normal', theme: 'Syntax Low', reason: 'One color for both.' },
    ] }));
    const output = review(await audit([FOLDER], { config }));
    assert.ok(output.includes('  - `Token: function` (2.55, minimum 4.5; it covers 15 syntax contexts, 4 of them below the minimum: function declarations and method declarations in TypeScript and JavaScript (2.55:1)): Declarations stay dim.'));
    assert.ok(output.includes('  - `keyword / function` (normal vision 0.0; it covers 15 pairs of syntax contexts, 3 of them below the minimum in these visions: Python: control keywords / function declarations; Rust: control keywords / function declarations; Go: control keywords / function declarations): One color for both.'));
    // The same 15 pairs are compared in each vision; an exception for every vision still covers 15, not 60.
    writeFileSync(config, JSON.stringify({ ignore: [{ pair: ['keyword', 'function'], theme: 'Syntax Low', reason: 'One color for both.' }] }));
    const everyVision = review(await audit([FOLDER], { config }));
    assert.match(everyVision, /`keyword \/ function` \([^\n]*; it covers 15 pairs of syntax contexts,/);
  });

  test('says that the measure of Python variables does not cover the arguments of a call', () => {
    assert.ok(text.includes('Python variables passed as arguments of a call have other scopes, which the measure of Python variables does not cover.'));
  });
});

describe('the injected grammars', () => {
  const NOTE = '**Injected grammars:** the extension injects grammars into `source.ts` and `source.python`.';

  test('are named for an extension folder, and for a theme file of that folder, with the measured languages only', async () => {
    assert.ok(review(general).includes(NOTE));
    assert.deepEqual(general.details.themes.map(({ injected }) => injected), Array(4).fill(['source.ts', 'source.python']));
    assert.ok(review(await audit([`${FOLDER}/themes/low.json`])).includes(NOTE));
  });

  test('are not named for a theme file alone, a grammar of other languages, an extension without one, or strict mode', async () => {
    for (const result of [
      await audit([alone('low.json')]),
      await audit([extension({}, [{ scopeName: 'injection.markdown', path: './x.json', injectTo: ['text.html.markdown'] }])]),
      await audit([extension({}, [{ language: 'python', scopeName: 'source.python', path: './x.json' }])]),
      strict,
    ]) {
      const output = review(result);
      assert.ok(!output.includes('Injected grammars'));
      assert.ok(output.length > 0);
    }
  });
});

describe('the JSON report', () => {
  test('is valid in general mode, with the new fields', () => {
    assert.ok(validateReport(JSON.parse(JSON.stringify(general.report))), schemaErrors());
    for (const entry of general.report.themes) {
      assert.equal(entry.syntax?.length, SYNTAX_CONTEXTS.length);
      assert.ok(entry.checks?.some(({ context }) => context));
      assert.ok(entry.distinctions?.some(({ contexts }) => contexts));
      assert.ok(entry.achromatopsia?.some(({ contexts }) => contexts));
    }
  });

  test('has none of them in strict mode', () => {
    assert.ok(validateReport(JSON.parse(JSON.stringify(strict.report))), schemaErrors());
    const json = JSON.stringify(strict.report);
    for (const field of ['"syntax"', '"context"', '"contexts"']) assert.ok(!json.includes(field), field);
    assert.ok(strict.details.themes.every(({ injected, audit: details }) => injected === undefined && details?.otherRoles === undefined));
  });
});
