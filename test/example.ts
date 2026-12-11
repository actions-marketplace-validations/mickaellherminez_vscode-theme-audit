// docs/maintainer-review-example.md: the maintainer review of the test theme Oracle Dark, as the command gives it at the
// version of package.json. `node scripts/example.ts` writes it again.

import { fileURLToPath } from 'node:url';

import { main } from '../src/main.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const EXAMPLE = fileURLToPath(new URL('../docs/maintainer-review-example.md', import.meta.url));

export async function example(): Promise<string> {
  let out = '';
  let err = '';
  await main(['test/data/oracle-extension/themes/dark.json', '--profile', 'maintainer'], { out: (text) => { out += text; }, err: (text) => { err += text; } }, ROOT);
  if (err !== '') throw new Error(err);
  return out;
}
