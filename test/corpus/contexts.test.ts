// The check samples of the syntax contexts, in each theme of the corpus: test/data/contexts-check.json, which
// docs/syntax-contexts.md shows, has the numbers and the exceptions that the package gives now.
// `npm run test:corpus` runs this test, after the download of the corpus.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import { CHECK_RECORD, readRecording, readResult } from '../contexts.ts';
import { checkContexts, corpusColors } from './contexts.ts';

const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-contexts-'));
after(() => { rmSync(temp, { recursive: true, force: true }); });

test('the share of the check samples that have the color of a context, and each exception, are those of the page', async () => {
  const colors = await corpusColors(temp);
  assert.equal(colors.length, 178);
  assert.deepEqual(checkContexts(readRecording(CHECK_RECORD), colors), readResult());
});
