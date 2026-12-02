// The golden tests: what the command writes for a set of scenarios, compared byte for byte with what the published
// vscode-theme-audit 0.2.1 wrote for them, so that a change of the code cannot change a public behavior of 0.2.1
// unnoticed: the text, JSON and Markdown reports, the exit codes, and the messages on stderr. `test/golden.test.ts`
// runs the scenarios with the sources; `scripts/golden.ts` writes the references again from npm, and compares the
// sources with 0.2.1 on other inputs, such as a private corpus.
//
// Two differences are replaced, each at one place where it is checked: the version of the tool, where each format
// writes it, and the folder where the command runs, at the start of the absolute paths of stderr. A third one is
// measured, outside the environment where the reference ran: the measures of the JSON report may differ in their last
// digits, as those of 0.2.1 itself do from one version of Node.js to another (MEASURE_TOLERANCE).

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The release that the references come from, as npm publishes it, and the dependencies it runs with. */
export const REFERENCE = {
  name: 'vscode-theme-audit',
  version: '0.2.1',
  /** `dist.integrity` of the package on npm: the SHA-512 of its .tgz. */
  integrity: 'sha512-glkVCwStbTtEjxH8ElFl2f7UM+VAsV2fK5/PPPaPIVCCqEfO/6EpnpIU4K6p1IIQgN7jYpxrCjgB+sCdtZeaIQ==',
  /** The versions of package-lock.json when 0.2.1 was published, so that only the code of the package differs. */
  dependencies: { 'jsonc-parser': '3.3.1', yauzl: '3.4.0', pend: '1.2.0' },
} as const;

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** The outputs of the reference, and manifest.json, which describes them. */
export const GOLDEN = join(ROOT, 'test', 'data', 'golden', REFERENCE.version);
/** The largest output of a scenario, in bytes, so that every reference stays a readable file of a reasonable size. */
export const MAX_BYTES = 1_000_000;
/** What stands for the folder where the command runs, and the separator after it, in the stored stderr. */
export const CWD = '<cwd>/';

/** What the command writes on stdout, which tells where the version of the tool is: `plain` has none. */
export type Stdout = 'text' | 'json' | 'markdown' | 'version' | 'plain';

export interface Scenario {
  name: string;
  args: readonly string[];
  /** The folder where the command runs, relative to the repository, with `/`. */
  cwd: string;
  stdout: Stdout;
  exitCode: 0 | 1 | 2;
}

const ORACLE = 'test/data/oracle-extension';
const DAY_NIGHT = 'test/data/365';
const FIXTURES = 'test/data/golden/fixtures';

const scenario = (name: string, args: readonly string[], stdout: Stdout, exitCode: 0 | 1 | 2, cwd = '.'): Scenario => (
  { name, args, cwd, stdout, exitCode }
);

export const SCENARIOS: readonly Scenario[] = [
  // An extension with four themes, one per type, that fail, with a warning: exit code 1. In strict mode, the
  // Markdown report reaches its limit of 60,000 bytes and says that its details are truncated.
  scenario('oracle-text', [ORACLE], 'text', 1),
  scenario('oracle-text-strict', [ORACLE, '--strict'], 'text', 1),
  scenario('oracle-json', [ORACLE, '--json'], 'json', 1),
  scenario('oracle-json-strict', ['--strict', '--format', 'json', ORACLE], 'json', 1),
  scenario('oracle-markdown', [ORACLE, '--format=markdown'], 'markdown', 1),
  scenario('oracle-markdown-strict', [ORACLE, '--format', 'markdown', '--strict'], 'markdown', 1),
  // The 48 themes of 365 Day & Night pass in both modes: exit code 0. Strict mode adds the variety of each theme type.
  // Their JSON reports are over 6 MB: two of their dark themes, copied as an extension of their own, give the variety
  // in a JSON report that passes.
  scenario('365-text', [DAY_NIGHT], 'text', 0),
  scenario('365-text-strict', [DAY_NIGHT, '--strict'], 'text', 0),
  scenario('365-markdown', [DAY_NIGHT, '--format=markdown'], 'markdown', 0),
  scenario('365-markdown-strict', [DAY_NIGHT, '--strict', '--format=markdown'], 'markdown', 0),
  scenario('variety-json-strict', [`${FIXTURES}/variety`, '--strict', '--format=json'], 'json', 0),
  // Theme files of two extensions in one command
  scenario('several-inputs-text', [`${ORACLE}/themes/hc-dark.json`, `${DAY_NIGHT}/themes/365-01-hc-dark-theme.json`], 'text', 1),
  scenario('several-inputs-markdown', [`${ORACLE}/themes/hc-dark.json`, `${DAY_NIGHT}/themes/365-01-hc-dark-theme.json`, '--format=markdown'], 'markdown', 1),
  // --config with exceptions: a check and a pair ignored with their reason, in one theme or one vision, and the
  // warnings of those that pass or that match nothing
  scenario('exceptions-text', ['--config', `${FIXTURES}/exceptions.json`, ORACLE], 'text', 1),
  scenario('exceptions-text-strict', ['--config', `${FIXTURES}/exceptions.json`, ORACLE, '--strict'], 'text', 1),
  scenario('exceptions-json', ['--config', `${FIXTURES}/exceptions.json`, ORACLE, '--json'], 'json', 1),
  scenario('exceptions-markdown', ['--config', `${FIXTURES}/exceptions.json`, ORACLE, '--format=markdown'], 'markdown', 1),
  // --config with thresholds: a lowered one gives a warning, and a measure that rounds to its minimum gets the
  // decimals that keep it on its side: 4.318 < 4.32 for a contrast, 7.367 for a ΔE2000 under 7.37
  scenario('precision-text', [`--config=${FIXTURES}/precision.json`, ORACLE], 'text', 1),
  scenario('precision-markdown', [`--config=${FIXTURES}/precision.json`, ORACLE, '--format=markdown'], 'markdown', 1),
  scenario('precision-json', [`--config=${FIXTURES}/precision.json`, `${ORACLE}/themes/dark.json`, '--json'], 'json', 1),
  // An extension with its own .vscode-theme-audit.json, a theme that can be read and one that cannot: exit code 2,
  // with the report
  scenario('unreadable-theme-text', [`${FIXTURES}/extension`], 'text', 2),
  scenario('unreadable-theme-json', [`${FIXTURES}/extension`, '--json'], 'json', 2),
  scenario('unreadable-theme-markdown', [`${FIXTURES}/extension`, '--format=markdown'], 'markdown', 2),
  // Errors that stop the command: nothing on stdout, a message on stderr, exit code 2. The paths that they give are
  // one name in the folder where the command runs, so that they are the same on every system once that folder is
  // replaced.
  scenario('missing-input', ['missing'], 'plain', 2),
  scenario('missing-config', ['--config', 'missing.json', ORACLE], 'plain', 2),
  scenario('invalid-config', ['--config', 'invalid-config.json', '../../oracle-extension'], 'plain', 2, FIXTURES),
  scenario('no-themes', ['.'], 'plain', 2, `${FIXTURES}/no-themes`),
  scenario('no-input', [], 'plain', 2),
  scenario('unknown-option', ['--colors', DAY_NIGHT], 'plain', 2),
  scenario('unknown-format', ['--format=html', DAY_NIGHT], 'plain', 2),
  scenario('conflicting-formats', ['--json', '--format=markdown', DAY_NIGHT], 'plain', 2),
  scenario('format-without-value', [DAY_NIGHT, '--format'], 'plain', 2),
  scenario('config-without-file', [DAY_NIGHT, '--config'], 'plain', 2),
  scenario('config-twice', ['--config', 'a.json', '--config=b.json', DAY_NIGHT], 'plain', 2),
  // Help and version: exit code 0, even after an option that is not valid
  scenario('help', ['--help'], 'plain', 0),
  scenario('help-after-unknown-option', ['--colors', '-h'], 'plain', 0),
  scenario('version', ['--version'], 'version', 0),
];

/**
 * A change of a public behavior made on purpose since the reference, by the pull request that makes it. In the output
 * of each scenario that it names, stdout or stderr, the text that the reference writes, `before`, found exactly once,
 * becomes `after`; no other scenario may write `before`, so that the change is described completely. The references
 * themselves stay those of the reference.
 */
export interface IntendedChange {
  why: string;
  before: string;
  after: string;
  scenarios: readonly string[];
}

export const INTENDED_CHANGES: readonly IntendedChange[] = [
  {
    why: 'The help gives --profile, which chooses the reporting profile: ci by default, or maintainer (#61)',
    before: '\n  --config <file>\n',
    after: [
      '',
      '  --profile <ci|maintainer>',
      '                 Choose the report profile (ci by default). ci writes the',
      '                 report in the format above; maintainer writes a complete',
      '                 accessibility review in Markdown, for theme maintainers',
      '  --config <file>',
      '',
    ].join('\n'),
    scenarios: [
      'no-input', 'unknown-option', 'unknown-format', 'conflicting-formats', 'format-without-value', 'config-without-file', 'config-twice',
      'help', 'help-after-unknown-option',
    ],
  },
];

/** What the sources must write for a scenario: the outputs of the reference, with the intended changes that name it. */
export function withIntendedChanges(name: string, outputs: { stdout: string; stderr: string }): { stdout: string; stderr: string } {
  const result = { ...outputs };
  for (const change of INTENDED_CHANGES.filter((c) => c.scenarios.includes(name))) {
    const found = (['stdout', 'stderr'] as const).flatMap((stream) => {
      const at = result[stream].indexOf(change.before);
      return at < 0 ? [] : [{ stream, at, again: result[stream].includes(change.before, at + 1) }];
    });
    const [only] = found;
    if (found.length !== 1 || !only || only.again) throw new Error(`${name}: the reference does not write once what this change replaces (${change.why})`);
    const text = result[only.stream];
    result[only.stream] = text.slice(0, only.at) + change.after + text.slice(only.at + change.before.length);
  }
  return result;
}

/** A version as npm accepts it, which the Markdown report escapes character by character. */
const VERSION = /^[0-9A-Za-z.+-]+$/;

/** Where a format writes the version of the tool: at the start of the output, or on a line of its own (Markdown). */
function versionAnchor(kind: Stdout, version: string): string | undefined {
  if (!VERSION.test(version)) throw new Error(`unexpected version: ${version}`);
  switch (kind) {
    case 'text': return `vscode-theme-audit ${version}, colors of VS Code `;
    case 'json': return `{\n  "format": 1,\n  "tool": {\n    "name": "vscode-theme-audit",\n    "version": "${version}"\n  },\n`;
    case 'markdown': return `\nTool version: ${version.replace(/[.+-]/g, (c) => `&#${String(c.codePointAt(0))};`)}. Colors of VS Code `;
    case 'version': return `${version}\n`;
    case 'plain': return undefined;
  }
}

/**
 * The output, with the version of the tool written as the reference writes it. The version is replaced at the one
 * place where its format writes it, where it must be exactly once; anywhere else, it stays as it is, and differs.
 * Throws when the output does not give the version at that place.
 */
export function withReferenceVersion(output: string, kind: Stdout, version: string): string {
  const from = versionAnchor(kind, version);
  const to = versionAnchor(kind, REFERENCE.version);
  if (from === undefined || to === undefined) return output;
  const at = output.indexOf(from);
  const once = at >= 0 && !output.includes(from, at + 1);
  const where = kind === 'markdown' ? at > 0 : kind === 'version' ? output === from : at === 0;
  if (!once || !where) throw new Error(`the ${kind} output does not give the version ${version} once, where ${REFERENCE.version} gives it`);
  return output.slice(0, at) + to + output.slice(at + from.length);
}

/** Stderr, with each path in the folder where the command ran starting with `<cwd>/` instead of that folder. */
export function withCwdPlaceholder(stderr: string, cwd: string): string {
  if (stderr.includes('<cwd>')) throw new Error(`stderr already contains <cwd>: ${stderr}`);
  return stderr.replaceAll(cwd + sep, CWD);
}

const cwds = new Map<string, string>();

/** The folder where a command runs, as it sees it (process.cwd()), which can differ from the path given to spawn. */
export function commandCwd(folder: string): string {
  let cwd = cwds.get(folder);
  if (cwd === undefined) {
    const result = spawnSync(process.execPath, ['-e', 'process.stdout.write(process.cwd())'], { cwd: folder, encoding: 'utf8' });
    if (result.status !== 0 || result.stdout === '') throw new Error(`cannot read the folder of a command in ${folder}: ${result.stderr}`);
    cwd = result.stdout;
    cwds.set(folder, cwd);
  }
  return cwd;
}

export interface Run {
  exitCode: number | null;
  stdout: string;
  stderr: string;
}

/** Runs a script of Node.js with its arguments in a folder, and resolves to its exit code and outputs, in UTF-8. */
export function run(script: string, args: readonly string[], cwd: string): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
    child.on('error', reject);
    child.on('close', (exitCode) => {
      resolve({ exitCode, stdout: Buffer.concat(stdout).toString('utf8'), stderr: Buffer.concat(stderr).toString('utf8') });
    });
  });
}

/** Runs the functions with at most `limit` at a time, and resolves to their results, in order. */
export async function pool<T>(tasks: readonly (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results = new Array<T>(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const index = next++;
      const task = tasks[index];
      if (task) results[index] = await task();
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, tasks.length)) }, worker));
  return results;
}

export const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

/** An output of the reference: its size in UTF-8 bytes, its SHA-256, and the file that holds it unless it is empty. */
export interface StoredOutput {
  bytes: number;
  sha256: string;
  file?: string;
}

/** Where the reference ran. */
export interface Environment {
  node: string;
  v8: string;
  platform: string;
  arch: string;
}

export function environment(): Environment {
  return { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch };
}

export interface Manifest {
  description: string;
  reference: { name: string; version: string; integrity: string; dependencies: Record<string, string> };
  environment: Environment;
  scenarios: Record<string, { args: string[]; cwd: string; exitCode: number | null; stdout: StoredOutput; stderr: StoredOutput }>;
}

export const MANIFEST = join(GOLDEN, 'manifest.json');

export function readManifest(): Manifest {
  return JSON.parse(readFileSync(MANIFEST, 'utf8')) as Manifest;
}

/**
 * Whether the tests run where the reference ran, with the same V8, system and processor, and so the same Math.pow:
 * the JSON reports are then compared byte for byte, without MEASURE_TOLERANCE.
 */
export function sameEnvironment(reference: Environment): boolean {
  const here = environment();
  return here.v8 === reference.v8 && here.platform === reference.platform && here.arch === reference.arch;
}

/** The stored output of a scenario. */
export function storedText(output: StoredOutput): string {
  return output.file === undefined ? '' : readFileSync(join(GOLDEN, output.file), 'utf8');
}

/**
 * The keys of the JSON report whose numbers are measures computed with Math.pow: the contrast of a check (`value`),
 * the CIEDE2000 and CIE76 differences of a pair, and those of the variety (`deltaE`, `meanDeltaE2000`). Every other
 * number, a minimum, a threshold, a count or the format, is compared exactly.
 */
export const MEASURES: ReadonlySet<string> = new Set(['value', 'deltaE2000', 'cie76', 'deltaE', 'meanDeltaE2000']);

/**
 * How far apart a measure of a JSON report may be from that of the reference, relative to its value, when the tests do
 * not run where the reference ran. Math.pow differs in its last bit between the V8 of Node.js 22 and that of Node.js
 * 24, which gives the result of the pow function of the system: the published 0.2.1 itself writes 8.051429570996813
 * with one and 8.051429570996815 with the other, for the same colors. Over the JSON reports of these scenarios and of
 * the 48 themes of 365 Day & Night, only the keys of MEASURES differ, by 1.4e-13 of their value at most, and none near
 * zero. The limit is about 7 times that, with no absolute part: a measure of 0 stays 0.
 */
export const MEASURE_TOLERANCE = 1e-12;

/** A number of a JSON text, as written, with the key of the value that it is or that holds it (an array). */
interface JsonNumber {
  text: string;
  key: string | undefined;
}

/** The numbers of a JSON text, and the text around them. */
function jsonNumbers(text: string): { around: string[]; numbers: JsonNumber[] } {
  const around: string[] = [];
  const numbers: JsonNumber[] = [];
  // For each open object or array: whether it is an array, and the key of the value before it opened
  const open: { array: boolean; key: string | undefined }[] = [];
  let key: string | undefined;
  let last = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (c === '"') {
      // A string, with its escaped characters: its digits are not numbers. Followed by a colon, it is a key.
      const start = i + 1;
      for (i++; i < text.length && text.charAt(i) !== '"'; i++) if (text.charAt(i) === '\\') i++;
      let next = i + 1;
      while (next < text.length && ' \t\r\n'.includes(text.charAt(next))) next++;
      if (text.charAt(next) === ':') key = text.slice(start, i);
    } else if (c === '{' || c === '[') {
      open.push({ array: c === '[', key });
      if (c === '{') key = undefined;
    } else if (c === '}' || c === ']') {
      key = open.pop()?.key;
    } else if (c === '-' || (c >= '0' && c <= '9')) {
      let end = i + 1;
      while (end < text.length && /[0-9.eE+-]/.test(text.charAt(end))) end++;
      const holder = open.at(-1);
      around.push(text.slice(last, i));
      numbers.push({ text: text.slice(i, end), key: holder?.array === true ? holder.key : key });
      last = end;
      i = end - 1;
    }
  }
  around.push(text.slice(last));
  return { around, numbers };
}

export interface JsonComparison {
  /** The text around the numbers is the same, and each number is the same, or a measure within MEASURE_TOLERANCE. */
  same: boolean;
  /** The measures written differently. */
  differing: number;
  /** Their largest difference, relative to their value. */
  largest: number;
  /** The first difference that is not allowed. */
  problem?: string;
}

/**
 * Compares a JSON report with that of the reference: the same text around the numbers, keys, strings, statuses and
 * colors included, the same numbers, and only the measures of MEASURES within MEASURE_TOLERANCE of their value.
 */
export function compareJson(expected: string, actual: string): JsonComparison {
  const a = jsonNumbers(expected);
  const b = jsonNumbers(actual);
  if (a.around.length !== b.around.length || a.around.some((text, i) => text !== b.around[i])) {
    return { same: false, differing: 0, largest: 0, problem: 'the text around the numbers differs' };
  }
  let differing = 0;
  let largest = 0;
  for (const [i, x] of a.numbers.entries()) {
    const y = b.numbers[i];
    if (y === undefined || x.text === y.text) continue;
    const [u, v] = [Number(x.text), Number(y.text)];
    const relative = Math.abs(u - v) / Math.max(Math.abs(u), Math.abs(v));
    if (x.key === undefined || !MEASURES.has(x.key) || !(relative <= MEASURE_TOLERANCE)) {
      return { same: false, differing, largest, problem: `"${String(x.key)}": ${x.text} became ${y.text}` };
    }
    differing++;
    largest = Math.max(largest, relative);
  }
  return { same: true, differing, largest };
}

/** Where two texts first differ: the line, with both versions of it. */
export function firstDifference(expected: string, actual: string): string {
  const a = expected.split('\n');
  const b = actual.split('\n');
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      const show = (line: string | undefined) => (line === undefined ? '(no line)' : JSON.stringify(line.length > 300 ? `${line.slice(0, 300)}…` : line));
      return `line ${String(i + 1)}:\n  ${REFERENCE.version}: ${show(a[i])}\n  now: ${show(b[i])}`;
    }
  }
  return 'same lines';
}
