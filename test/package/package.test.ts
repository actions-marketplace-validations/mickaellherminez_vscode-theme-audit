// The content of the package published to npm, as `npm pack --dry-run` lists it: the compiled code, its types, the
// JSON schema of the report and the documents, nothing else, under a size limit. It needs dist/, so it runs after
// the build: `npm run test:package` (which builds first), and at the end of `npm run check`.

import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

interface PackResult { size: number; unpackedSize: number; files: { path: string; size: number }[] }

/**
 * The largest package accepted, compressed and unpacked, in bytes. Raised from 140,000 and 580,000 for the table of
 * the syntax contexts (src/contexts.ts), when the package was 205 bytes under the first limit; then from 150,000 for
 * the syntax contexts in the audit, which made it 150,133 bytes (596,485 unpacked). The later clarification of context
 * words in the maintainer review needs 601,000 unpacked. Where to start and its source explanation need 605,000 unpacked;
 * the compressed limit stays at 155,000. The remaining documentation and transparent-background clarification need
 * 607,000 unpacked. The inactive-selection correction and its upgrade notes need 609,000 unpacked
 * (608,814 measured); the compressed limit remains unchanged. The release notes and documentation of 0.4.0 need 610,000
 * unpacked (609,504 measured, 153,810 compressed). The CHANGELOG entries after 0.4.0 (#89, #92) need 611,000 unpacked
 * (610,284 measured, 153,971 compressed).
 */
const MAX_SIZE = 155_000;
const MAX_UNPACKED_SIZE = 611_000;

const ROOT = new URL('../../', import.meta.url);
// execSync runs a shell, which finds npm on every system (npm.cmd on Windows)
const [pack] = JSON.parse(execSync('npm pack --dry-run --json --ignore-scripts', { cwd: ROOT, encoding: 'utf8' })) as PackResult[];
if (!pack) throw new Error('npm pack gave no result');
const files = pack.files.map((file) => file.path).sort();

test('the package contains the compiled code, the schemas and the documents only', () => {
  const documents = ['CHANGELOG.md', 'LICENSE', 'README.md', 'THIRD-PARTY-NOTICES.md', 'package.json', 'schema/config-v1.schema.json', 'schema/report-v1.schema.json'];
  const sources = readdirSync(new URL('src/', ROOT)).filter((name) => name.endsWith('.ts')).map((name) => name.slice(0, -'.ts'.length));
  const compiled = sources.flatMap((name) => [`dist/${name}.d.ts`, `dist/${name}.js`]);
  assert.deepEqual(files, [...documents, ...compiled].sort());
});

test('the command of the package is compiled and runs with Node.js', () => {
  const manifest = JSON.parse(readFileSync(new URL('package.json', ROOT), 'utf8')) as { bin: Record<string, string>; exports: string; types: string };
  for (const path of [...Object.values(manifest.bin), manifest.exports, manifest.types]) {
    assert.ok(files.includes(path.replace(/^\.\//, '')), `${path} is not in the package`);
  }
  const cli = readFileSync(new URL(manifest.bin['vscode-theme-audit'] ?? '', ROOT), 'utf8');
  assert.ok(cli.startsWith('#!/usr/bin/env node\n'), 'the command starts with #!/usr/bin/env node');
});

test(`the package stays under ${String(MAX_SIZE / 1000)} kB, and ${String(MAX_UNPACKED_SIZE / 1000)} kB unpacked`, () => {
  assert.ok(pack.size <= MAX_SIZE, `${String(pack.size)} bytes`);
  assert.ok(pack.unpackedSize <= MAX_UNPACKED_SIZE, `${String(pack.unpackedSize)} bytes unpacked`);
});
