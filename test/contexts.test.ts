// The table of the syntax contexts (src/contexts.ts) comes from what VS Code showed (test/data/vscode-contexts.json).
// test/corpus/inspect.test.ts compares the colors of this record with those that the package finds.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

import { DISTINCT_TOKENS } from '../src/audit.ts';
import { MAIN_ROLES, SYNTAX_CONTEXTS } from '../src/contexts.ts';
import {
  CHECK_RECORD, CHECK_RESULT, CHECK_SAMPLES, CONTEXT_PLACES, CONTEXT_RECORD, CONTEXT_SAMPLES, DOCUMENT, LANGUAGES, LEFT_OUT, REASONS, ROLES,
  TABLE, checkLabels, contextsDocument, readRecording, readResult, reasonOf, resultSource, semanticTheme, tableSource, tokenAt, tokenOf,
} from './contexts.ts';
import type { Recording } from './contexts.ts';

const record = readRecording(CONTEXT_RECORD);
const checkRecord = readRecording(CHECK_RECORD);
const stack = (scopes: readonly string[], semantic?: { type: string; modifiers: readonly string[] }) =>
  [...scopes, ...(semantic ? ['|', semantic.type, ...semantic.modifiers] : [])].join(' ');

/** Each place read, in each theme, is in the sample, and no word of the sample is missing. */
function checkPlaces({ themes }: Recording, samples: string): void {
  const names = readdirSync(samples).filter((name) => !name.startsWith('.')).sort();
  for (const theme of themes) {
    const files = theme.files ?? {};
    assert.deepEqual(Object.keys(files).sort(), names, theme.label);
    assert.equal(Object.values(files).flat().length, theme.places, theme.label);
    for (const [name, places] of Object.entries(files)) {
      const lines = readFileSync(join(samples, name), 'utf8').split(/\r?\n/);
      const read = lines.map((_, i) => places.filter(([line]) => line === i + 1).map((place) => place[2]).join(''));
      assert.deepEqual(read, lines.map((line) => line.replace(/\s+/g, '')), `${theme.label}: ${name}`);
      for (const [line, , text, index] of places) assert.ok(theme.tokens[index], `${name}:${String(line)} ${text}`);
    }
  }
}

describe('the syntax contexts', () => {
  test('the record has every word of the samples, in five themes', () => {
    assert.equal(record.vscode.version, '1.147.0');
    assert.equal(record.themes.length, 5);
    checkPlaces(record, CONTEXT_SAMPLES);
  });

  test('src/contexts.ts and docs/syntax-contexts.md are what scripts/contexts.ts writes from the record', () => {
    assert.equal(readFileSync(TABLE, 'utf8').replaceAll('\r\n', '\n'), tableSource(record));
    assert.equal(readFileSync(DOCUMENT, 'utf8').replaceAll('\r\n', '\n'), contextsDocument(record, readResult(), checkRecord));
  });

  test('each stack and semantic token of the table is at its places in the record, whatever the theme', () => {
    const wanted = new Set<string>();
    for (const [file, places] of Object.entries(CONTEXT_PLACES)) {
      for (const [category, role, line, word] of places) {
        const { language, scopes, semantic } = tokenAt(semanticTheme(record), file, line, word);
        wanted.add(`${category} ${role} ${language} ${stack(scopes, semantic)}`);
        for (const theme of record.themes) {
          const token = tokenAt(theme, file, line, word);
          assert.deepEqual(token.scopes, scopes, `${theme.label}: ${file}:${String(line)} ${word}`);
          if (token.semantic) assert.deepEqual(token.semantic, semantic, `${theme.label}: ${file}:${String(line)} ${word}`);
        }
      }
    }
    const found = SYNTAX_CONTEXTS.map(({ category, role, language, scopes, semantic }) => `${category} ${role} ${language} ${stack(scopes, semantic)}`);
    assert.deepEqual(found.toSorted(), [...wanted].sort());
    assert.equal(new Set(found).size, found.length);
  });

  test('each category to tell apart has its roles in the five languages, and nothing else', () => {
    assert.deepEqual(Object.keys(ROLES).sort(), [...DISTINCT_TOKENS].sort());
    const expected = Object.entries(ROLES).flatMap(([category, roles]) => roles.flatMap((role) => LANGUAGES.map((language) => `${category} ${role} ${language}`)));
    assert.deepEqual([...new Set(SYNTAX_CONTEXTS.map(({ category, role, language }) => `${category} ${role} ${language}`))].sort(), expected.toSorted());
    assert.deepEqual(MAIN_ROLES, { keyword: 'control', function: 'declaration', class: 'declaration', variable: 'reference', string: 'literal', number: 'literal', comment: 'line' });
  });

  test('imports, documentation comments, object creations and the sign of a comment are not in the table', () => {
    for (const { scopes } of SYNTAX_CONTEXTS) assert.doesNotMatch(scopes.join(' '), /import|documentation|docstring|\bnew\b|punctuation/);
  });

  test('a creation in Python has the stack of a call, so no theme can tell them apart', () => {
    const creation = tokenAt(semanticTheme(record), 'contexts.py', 38, 'Circle');
    assert.ok(SYNTAX_CONTEXTS.some(({ category, role, scopes }) => category === 'function' && role === 'call' && stack(scopes) === stack(creation.scopes)));
  });
});

describe('the samples that check the syntax contexts', () => {
  const labels = checkLabels();

  test('each word has the name of a category and of its role, or a known reason to be left out', () => {
    assert.deepEqual([...new Set(labels.map(({ file }) => file))].sort(), readdirSync(CHECK_SAMPLES).filter((name) => !name.startsWith('.')).sort());
    const roles = Object.entries(ROLES).flatMap(([category, names]) => names.map((role) => `${category}.${role}`));
    assert.deepEqual([...new Set(labels.map(({ label }) => label))].sort(), [...roles, ...Object.keys(LEFT_OUT)].sort());
  });

  test('the record has every word, in the same five themes as the record of the table', () => {
    assert.deepEqual(checkRecord.vscode, record.vscode);
    assert.deepEqual(checkRecord.themes.map(({ id, version, label }) => [id, version, label]), record.themes.map(({ id, version, label }) => [id, version, label]));
    checkPlaces(checkRecord, CHECK_SAMPLES);
  });

  test('each word with a category has the same stack in every theme', () => {
    for (const word of labels.filter(({ label }) => !(label in LEFT_OUT))) {
      const { scopes, semantic } = tokenOf(semanticTheme(checkRecord), word);
      for (const theme of checkRecord.themes) {
        const token = tokenOf(theme, word);
        assert.deepEqual(token.scopes, scopes, `${theme.label}: ${word.file}:${String(word.line)} ${word.word}`);
        if (token.semantic) assert.deepEqual(token.semantic, semantic, `${theme.label}: ${word.file}:${String(word.line)} ${word.word}`);
      }
    }
  });

  // test/corpus/contexts.test.ts computes these numbers again, with the themes of the corpus
  test('the result counts each word, and gives each exception with its reason', () => {
    const result = readResult();
    assert.equal(readFileSync(CHECK_RESULT, 'utf8').replaceAll('\r\n', '\n'), resultSource(result));
    assert.equal(result.words, labels.filter(({ label }) => !(label in LEFT_OUT)).length);
    assert.equal(result.compared, result.words * result.themes);
    assert.equal(result.compared - result.same, result.exceptions.reduce((sum, { words, themes }) => sum + words.length * themes, 0));
    for (const groups of [result.categories, result.languages]) {
      for (const name of ['words', 'sameStack', 'compared', 'same'] as const) {
        assert.equal(Object.values(groups).reduce((sum, group) => sum + group[name], 0), result[name]);
      }
    }
    assert.deepEqual(new Set(result.exceptions.map(reasonOf)), new Set(REASONS.map(([, , text]) => text)));
  });

  test('each language has words of each category and role', () => {
    for (const { category, role, language } of SYNTAX_CONTEXTS) {
      const extension = { typescript: 'ts', javascript: 'js', python: 'py', rust: 'rs', go: 'go' }[language];
      assert.ok(labels.some(({ file, label }) => file === `check.${extension}` && label === `${category}.${role}`), `${language}: ${category} ${role}`);
    }
  });
});
