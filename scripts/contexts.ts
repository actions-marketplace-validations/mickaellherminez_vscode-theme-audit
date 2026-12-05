// Writes the table of the syntax contexts, src/contexts.ts, and its page, docs/syntax-contexts.md, from the record of
// its samples, after a new record or a change of the places that it comes from (CONTEXT_PLACES in test/contexts.ts):
//
//   node scripts/contexts.ts

import { writeFileSync } from 'node:fs';

import { CONTEXT_RECORD, DOCUMENT, TABLE, contextsDocument, readRecording, tableSource } from '../test/contexts.ts';

const record = readRecording(CONTEXT_RECORD);
for (const [file, text] of [[TABLE, tableSource(record)], [DOCUMENT, contextsDocument(record)]] as const) {
  writeFileSync(file, text);
  console.log(`wrote ${file}`);
}
