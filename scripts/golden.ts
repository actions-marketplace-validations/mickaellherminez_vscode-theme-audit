// The references of the golden tests (test/golden.ts): the outputs of the published vscode-theme-audit 0.2.1. The
// script downloads its .tgz from npm, checks its SHA-512 against the integrity that npm published, installs it in a
// temporary folder with the dependencies of package-lock.json at the time, and runs it with this Node.js.
//
//   node scripts/golden.ts                     Run each scenario twice with 0.2.1 (both runs must give the same exit
//                                              code and bytes), then write test/data/golden/0.2.1/ again
//   node scripts/golden.ts --check             The same, but compare with the files of test/data/golden/0.2.1/
//                                              instead of writing them
//   node scripts/golden.ts --compare <input>... [--out <folder>]
//                                              Run 0.2.1 and the sources on each input (theme file, extension folder
//                                              or .vsix), in both modes and the three formats, and print only whether
//                                              they give the same exit code and bytes. With --out, write both outputs
//                                              of each difference into that folder, which must be outside the
//                                              repository. For a private corpus: the printed lines name no theme,
//                                              no input and no result.

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

import {
  CWD, GOLDEN, MANIFEST, MAX_BYTES, MEASURE_TOLERANCE, REFERENCE, ROOT, SCENARIOS, commandCwd, compareJson, environment, pool, readManifest, run, sha256, storedText,
  sameEnvironment, withCwdPlaceholder, withReferenceVersion,
} from '../test/golden.ts';
import type { Manifest, Run, Scenario, Stdout, StoredOutput } from '../test/golden.ts';

const USAGE = 'Usage: node scripts/golden.ts [--check | --compare <input>... [--out <folder>]]\n';
const SOURCES = join(ROOT, 'src', 'cli.ts');
const LIMIT = availableParallelism();

let options: { check?: boolean; compare?: boolean; out?: string };
let inputs: string[];
try {
  const parsed = parseArgs({ options: { check: { type: 'boolean' }, compare: { type: 'boolean' }, out: { type: 'string' } }, allowPositionals: true });
  options = parsed.values;
  inputs = parsed.positionals;
  if (options.check === true && options.compare === true) throw new Error('--check and --compare do not go together');
  if ((options.compare === true) !== (inputs.length > 0)) throw new Error('--compare needs inputs, and only --compare takes them');
  if (options.out !== undefined && options.compare !== true) throw new Error('--out goes with --compare');
  const inside = options.out === undefined ? undefined : relative(ROOT, resolve(options.out));
  if (inside !== undefined && inside !== '..' && !inside.startsWith(`..${sep}`) && !isAbsolute(inside)) {
    throw new Error(`--out ${String(options.out)} is inside the repository: give a folder outside it, so that no output is committed`);
  }
} catch (error) {
  process.stderr.write(`golden: ${error instanceof Error ? error.message : String(error)}\n${USAGE}`);
  process.exit(2);
}

/** Downloads 0.2.1 from npm, checks its integrity, and installs it in a temporary folder: the path of its command. */
function installReference(folder: string): string {
  const spec = `${REFERENCE.name}@${REFERENCE.version}`;
  // execSync runs a shell, which finds npm on every system (npm.cmd on Windows)
  const [packed] = JSON.parse(execSync(`npm pack ${spec} --json --pack-destination .`, { cwd: folder, encoding: 'utf8' })) as { filename: string }[];
  if (!packed) throw new Error(`npm pack ${spec} gave no file`);
  const integrity = `sha512-${createHash('sha512').update(readFileSync(join(folder, packed.filename))).digest('base64')}`;
  if (integrity !== REFERENCE.integrity) throw new Error(`${packed.filename}: integrity ${integrity}, expected ${REFERENCE.integrity} (REFERENCE in test/golden.ts)`);
  const dependencies = { [REFERENCE.name]: `file:./${packed.filename}`, ...REFERENCE.dependencies };
  writeFileSync(join(folder, 'package.json'), `${JSON.stringify({ private: true, dependencies }, null, 2)}\n`);
  execSync('npm install --ignore-scripts --no-audit --no-fund', { cwd: folder, stdio: ['ignore', 'ignore', 'inherit'] });
  const lock = JSON.parse(readFileSync(join(folder, 'package-lock.json'), 'utf8')) as { packages: Record<string, { version?: string }> };
  const installed = Object.entries(lock.packages).filter(([path]) => path.startsWith('node_modules/'))
    .map(([path, entry]) => `${path.slice('node_modules/'.length)}@${entry.version ?? '?'}`).sort();
  const expected = [spec, ...Object.entries(REFERENCE.dependencies).map(([name, version]) => `${name}@${version}`)].sort();
  if (installed.join() !== expected.join()) throw new Error(`installed ${installed.join(', ')}, expected ${expected.join(', ')}`);
  console.log(`${spec} from npm, integrity checked, with ${Object.entries(REFERENCE.dependencies).map(([n, v]) => `${n} ${v}`).join(', ')}, on Node.js ${process.version}`);
  return join(folder, 'node_modules', REFERENCE.name, 'dist', 'cli.js');
}

/** What 0.2.1 writes for a scenario, run twice: a difference between both runs throws. */
async function reference(cli: string, scenario: Scenario): Promise<Run> {
  const folder = join(ROOT, scenario.cwd);
  const [first, second] = [await run(cli, scenario.args, folder), await run(cli, scenario.args, folder)];
  if (first.exitCode !== second.exitCode || first.stdout !== second.stdout || first.stderr !== second.stderr) {
    throw new Error(`${scenario.name}: two runs of ${REFERENCE.version} differ`);
  }
  if (first.exitCode !== scenario.exitCode) throw new Error(`${scenario.name}: exit code ${String(first.exitCode)}, the scenario expects ${String(scenario.exitCode)}`);
  // Checks that the version is where the tests replace it
  withReferenceVersion(first.stdout, scenario.stdout, REFERENCE.version);
  return { ...first, stderr: withCwdPlaceholder(first.stderr, commandCwd(folder)) };
}

function stored(name: string, text: string): StoredOutput {
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes > MAX_BYTES) throw new Error(`${name}: ${String(bytes)} bytes, over ${String(MAX_BYTES)}: choose a smaller input`);
  return { bytes, sha256: sha256(text), ...(bytes > 0 ? { file: name } : {}) };
}

/** The manifest and the stored files of the reference outputs. */
function references(results: readonly Run[]): { manifest: Manifest; files: Map<string, string> } {
  const files = new Map<string, string>();
  const scenarios: Manifest['scenarios'] = {};
  SCENARIOS.forEach((scenario, index) => {
    const result = results[index];
    if (!result) throw new Error(`${scenario.name}: no result`);
    const stdout = stored(`${scenario.name}.stdout`, result.stdout);
    const stderr = stored(`${scenario.name}.stderr`, result.stderr);
    if (stdout.file !== undefined) files.set(stdout.file, result.stdout);
    if (stderr.file !== undefined) files.set(stderr.file, result.stderr);
    scenarios[scenario.name] = { args: [...scenario.args], cwd: scenario.cwd, exitCode: result.exitCode, stdout, stderr };
  });
  const manifest: Manifest = {
    description: `The outputs of the published ${REFERENCE.name} ${REFERENCE.version} for the scenarios of test/golden.ts, written by scripts/golden.ts: the exit code, and for stdout and stderr their size in UTF-8 bytes, their SHA-256 and the file that holds them, unless they are empty. In stderr, ${CWD} stands for the folder where the command ran.`,
    reference: { name: REFERENCE.name, version: REFERENCE.version, integrity: REFERENCE.integrity, dependencies: { ...REFERENCE.dependencies } },
    environment: environment(),
    scenarios,
  };
  return { manifest, files };
}

/**
 * The scenarios whose outputs differ from the committed references, compared as the golden tests compare them: byte
 * for byte where the references were written, and elsewhere the measures of a JSON report within MEASURE_TOLERANCE.
 */
function differences(manifest: Manifest, files: ReadonlyMap<string, string>): string[] {
  const committed = readManifest();
  const found: string[] = [];
  if (JSON.stringify(committed.reference) !== JSON.stringify(manifest.reference)) found.push('reference');
  const generated = (output: StoredOutput) => (output.file === undefined ? '' : files.get(output.file) ?? '');
  const exact = sameEnvironment(committed.environment);
  const where = `${committed.environment.platform} ${committed.environment.arch}, Node.js ${committed.environment.node}`;
  console.log(exact ? `same environment as the references (${where}): compared byte for byte` : `the references were written on ${where}: the measures of the JSON reports are compared within ${String(MEASURE_TOLERANCE)} of their value`);
  for (const scenario of SCENARIOS) {
    const old = committed.scenarios[scenario.name];
    const now = manifest.scenarios[scenario.name];
    if (old === undefined || now === undefined) {
      found.push(`${scenario.name} (no reference)`);
      continue;
    }
    const [before, after] = [storedText(old.stdout), generated(now.stdout)];
    const stdout = before === after || (scenario.stdout === 'json' && !exact && compareJson(before, after).same);
    const same = JSON.stringify([old.args, old.cwd, old.exitCode]) === JSON.stringify([now.args, now.cwd, now.exitCode])
      && storedText(old.stderr) === generated(now.stderr) && stdout;
    if (!same) found.push(scenario.name);
    else if (before !== after) console.log(`${scenario.name}: measures of the JSON report differ in their last digits`);
  }
  for (const name of Object.keys(committed.scenarios)) if (!(name in manifest.scenarios)) found.push(`${name} (no longer a scenario)`);
  return found;
}

async function writeReferences(cli: string, check: boolean): Promise<number> {
  const results = await pool(SCENARIOS.map((scenario) => () => reference(cli, scenario)), LIMIT);
  const { manifest, files } = references(results);
  console.log(`${String(SCENARIOS.length)} scenarios, each run twice with the same exit code and bytes`);
  if (check) {
    const found = differences(manifest, files);
    console.log(found.length === 0 ? `${relative(ROOT, GOLDEN)} gives the outputs of ${REFERENCE.version}` : `differs from ${REFERENCE.version}: ${found.join(', ')}`);
    return found.length === 0 ? 0 : 1;
  }
  rmSync(GOLDEN, { recursive: true, force: true });
  mkdirSync(GOLDEN, { recursive: true });
  for (const [file, text] of files) writeFileSync(join(GOLDEN, file), text);
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`wrote ${relative(ROOT, MANIFEST)} and ${String(files.size)} outputs`);
  return 0;
}

const VARIANTS: readonly { label: string; args: readonly string[]; stdout: Stdout }[] = [false, true].flatMap((strict) => (
  (['text', 'json', 'markdown'] as const).map((format) => ({
    label: `${strict ? 'strict' : 'general'} ${format}`, args: [...(strict ? ['--strict'] : []), `--format=${format}`], stdout: format,
  }))
));

/** Whether the sources give what 0.2.1 gives, once the version of the tool is replaced at its place. */
function sameAsReference(old: Run, now: Run, stdout: Stdout, version: string): boolean {
  let converted: string;
  try {
    converted = withReferenceVersion(now.stdout, now.stdout === '' ? 'plain' : stdout, version);
  } catch {
    return false;
  }
  return old.exitCode === now.exitCode && old.stdout === converted && old.stderr === now.stderr;
}

async function compare(cli: string, out: string | undefined): Promise<number> {
  const version = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
  if (out !== undefined) mkdirSync(out, { recursive: true });
  console.log(`sources ${version} against ${REFERENCE.version}`);
  let differ = 0;
  for (const [index, input] of inputs.entries()) {
    const label = `input ${String(index + 1)} of ${String(inputs.length)}`;
    const results = await pool(VARIANTS.map((variant) => async () => {
      const args = [input, ...variant.args];
      const [old, now] = [await run(cli, args, process.cwd()), await run(SOURCES, args, process.cwd())];
      return { variant, old, now, same: sameAsReference(old, now, variant.stdout, version) };
    }), LIMIT);
    const different = results.filter((result) => !result.same);
    differ += different.length;
    console.log(`${label}: ${String(results.length - different.length)} of ${String(results.length)} runs identical${different.length > 0 ? `; differs: ${different.map((r) => r.variant.label).join(', ')}` : ''}`);
    if (out !== undefined) {
      for (const { variant, old, now } of different) {
        const base = join(out, `${String(index + 1)}-${variant.label.replace(' ', '-')}`);
        for (const [name, result] of [[REFERENCE.version, old], ['now', now]] as const) {
          writeFileSync(`${base}.${name}.stdout`, result.stdout);
          writeFileSync(`${base}.${name}.stderr`, `${result.stderr}${result.stderr === '' ? '' : '\n'}exit code ${String(result.exitCode)}\n`);
        }
      }
    }
  }
  const total = inputs.length * VARIANTS.length;
  console.log(`${String(total)} runs: ${String(total - differ)} identical, ${String(differ)} different`);
  return differ === 0 ? 0 : 1;
}

const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-golden-'));
try {
  const cli = installReference(temp);
  process.exitCode = options.compare === true ? await compare(cli, options.out) : await writeReferences(cli, options.check === true);
} catch (error) {
  process.stderr.write(`golden: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
