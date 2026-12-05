// What VS Code showed for the samples of the syntax contexts (test/data/vscode-contexts.json).
// test/corpus/inspect.test.ts compares the colors of this record with those that the package finds.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

import { CONTEXT_RECORD, CONTEXT_SAMPLES, readRecording } from './contexts.ts';
import type { Recording } from './contexts.ts';

const record = readRecording(CONTEXT_RECORD);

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
});
