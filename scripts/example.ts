// Writes docs/maintainer-review-example.md again, after a change of the maintainer review or of the version:
//
//   node scripts/example.ts

import { writeFileSync } from 'node:fs';

import { EXAMPLE, example } from '../test/example.ts';

writeFileSync(EXAMPLE, await example());
console.log(`wrote ${EXAMPLE}`);
