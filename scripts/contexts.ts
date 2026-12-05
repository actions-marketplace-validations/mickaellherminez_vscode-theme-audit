// Writes the table of the syntax contexts, src/contexts.ts, and its page, docs/syntax-contexts.md, from the record of
// its samples, after a new record or a change of the places that it comes from (CONTEXT_PLACES in test/contexts.ts).
//
//   node scripts/contexts.ts           Write both
//   node scripts/contexts.ts --check   Also compare the check samples with the new table, in each theme of the corpus,
//                                      and write test/data/contexts-check.json, which the page shows. It needs the
//                                      .vsix files of `npm run corpus`, and takes a few seconds.

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import {
  CHECK_RECORD, CHECK_RESULT, CONTEXT_RECORD, DOCUMENT, TABLE, contextsDocument, readRecording, readResult, resultSource, tableSource,
} from '../test/contexts.ts';

const { values: options } = parseArgs({ options: { check: { type: 'boolean', default: false } } });

function write(file: string, text: string): void {
  writeFileSync(file, text);
  console.log(`wrote ${file}`);
}

const record = readRecording(CONTEXT_RECORD);
const checkRecord = readRecording(CHECK_RECORD);
write(TABLE, tableSource(record));
if (options.check) {
  // Imported here, since it reads the table that was just written
  const { checkContexts, corpusColors } = await import('../test/corpus/contexts.ts');
  const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-contexts-'));
  try {
    write(CHECK_RESULT, resultSource(checkContexts(checkRecord, await corpusColors(temp))));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
write(DOCUMENT, contextsDocument(record, readResult(), checkRecord));
