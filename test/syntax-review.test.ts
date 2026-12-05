// Synthetic regressions for the words of syntax contexts. No measure or JSON field changes with these descriptions.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { SYNTAX_CONTEXTS } from '../src/contexts.ts';
import type { SyntaxContext } from '../src/contexts.ts';
import { maintainerReport } from '../src/maintainer.ts';
import { contrastOpportunities } from '../src/observations.ts';
import { auditInputsWithDetails } from '../src/report.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const general = await auditInputsWithDetails(['test/data/syntax-review'], { version: 'test', cwd: ROOT });
const text = maintainerReport(general.report, general.details);

test('parameter references and declarations do not contradict other variables in the same contrast cell', () => {
  const cell = text.split('\n').find((line) => line.startsWith('| `Token: variable`<br>'));
  assert.ok(cell);
  assert.ok(cell.includes('Lowest: **TypeScript, parameter references**'), cell);
  assert.ok(cell.includes('parameter declarations'), cell);
  assert.ok(cell.includes('At or above the minimum: variable references'), cell);
  assert.ok(!cell.includes('Lowest: **TypeScript, variable references**'), cell);
});

test('a shared syntax rule names the contexts where the two categories have the same original color', async () => {
  const checkSentence = (output: string) => {
    const sentence = output.split('\n').find((line) => line.startsWith('- **keyword and function** have the same color, `#C0C0FF`'));
    assert.ok(sentence);
    assert.ok(sentence.includes('for control keywords and function declarations in Python'), sentence);
    assert.ok(!sentence.includes('TypeScript'), sentence);
    assert.ok(!sentence.includes('JavaScript'), sentence);
  };
  checkSentence(text);
  // Two different original colors round to the same simulated color. That vision then selects TypeScript, but
  // the sentence about the original shared color must still describe Python, the pair selected in normal vision.
  const folder = mkdtempSync(join(tmpdir(), 'syntax-review-rounding-'));
  try {
    const source = readFileSync(join(ROOT, 'test/data/syntax-review/themes/shared-python.json'), 'utf8');
    const file = join(folder, 'theme.json');
    writeFileSync(file, source.replace('#ff8080', '#010000').replace('#80ff80', '#020000'));
    const result = await auditInputsWithDetails([file], { version: 'test', cwd: ROOT });
    const pair = result.report.themes[0]?.distinctions?.filter(({ pair }) => pair.join('/') === 'keyword/function') ?? [];
    assert.deepEqual(pair.find(({ view }) => view === 'normal')?.colors, ['#C0C0FF', '#C0C0FF']);
    assert.deepEqual(pair.find(({ view }) => view === 'protan')?.colors, ['#010000', '#020000']);
    assert.equal(pair.find(({ view }) => view === 'protan')?.deltaE2000, 0);
    checkSentence(maintainerReport(result.report, result.details));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

// Render two synthetic context values through the actual contrast-cell renderer. Trying every pair of contexts of
// one category and language tests the whole frozen table, even when today's theme fixtures give them equal colors.
function cell(a: SyntaxContext, b: SyntaxContext, secondValue: number): string {
  const theme = general.report.themes[0];
  const audit = general.details.themes[0]?.audit;
  const index = theme?.checks?.findIndex(({ label }) => label === 'Token: variable') ?? -1;
  const check = theme?.checks?.[index];
  const detail = audit?.checks[index];
  assert.ok(theme && audit && check && detail?.measure === 'contrast');
  return [...contrastOpportunities({
    theme: { ...theme, checks: [{ ...check, label: `Token: ${a.category}`, value: 2, minimum: 4.5, status: 'fail' }] },
    audit: { ...audit, checks: [{ ...detail, contexts: [{ context: a, value: 2 }, { context: b, value: secondValue }] }] },
    files: [], strict: false, minimum: 7, reference: 7,
  }, (title) => title)].find((line) => line.startsWith('| `Token:')) ?? assert.fail('No contrast cell');
}

test('no contrast cell puts the same words and language in different groups, for every frozen context', () => {
  let compared = 0;
  for (const [i, a] of SYNTAX_CONTEXTS.entries()) for (const b of SYNTAX_CONTEXTS.slice(i + 1)) {
    if (a.category !== b.category || a.language !== b.language) continue;
    for (const secondValue of [3, 10]) {
      const line = cell(a, b, secondValue);
      const [, language, word] = /Lowest: \*\*([^,]+), ([^*]+)\*\*/.exec(line) ?? [];
      assert.ok(language && word);
      const others = line.split(secondValue < 4.5 ? 'Also below the minimum: ' : 'At or above the minimum: ')[1];
      assert.ok(others && !others.startsWith(`${word} in ${language} (`), line);
      compared++;
    }
  }
  assert.ok(compared > 100, 'The invariant exercises the whole table, not just the two regressions');
});

test('context words distinguish semantic roles, scope roles and the Rust parameter declaration', () => {
  const words = SYNTAX_CONTEXTS.map((context) => {
    const other = SYNTAX_CONTEXTS.find((candidate) => candidate !== context && candidate.category === context.category);
    assert.ok(other);
    const [, word] = /Lowest: \*\*[^,]+, ([^*]+)\*\*/.exec(cell(context, other, 10)) ?? [];
    return { context, word };
  });
  const word = (predicate: (context: SyntaxContext) => boolean) => words.find(({ context }) => predicate(context))?.word;
  assert.equal(word((c) => c.semantic?.type === 'method' && c.role === 'declaration'), 'method declarations');
  assert.equal(word((c) => c.semantic?.type === 'method' && c.role === 'call'), 'method calls');
  assert.equal(word((c) => c.semantic?.modifiers.includes('readonly') === true && c.role === 'reference'), 'constant references');
  assert.equal(word((c) => c.scopes.includes('meta.type.annotation.ts')), 'type annotations');
  assert.equal(word((c) => c.scopes.includes('entity.other.inherited-class.ts')), 'inherited classes');
  assert.equal(word((c) => c.language === 'rust' && c.category === 'variable' && c.scopes.includes('meta.function.definition.rust')), 'parameter declarations');
  assert.equal(word((c) => c.category === 'keyword' && c.scopes.includes('meta.var.expr.ts')), 'variable declaration keywords');
});
