// The references of the golden tests (test/golden.ts): the outputs of the published vscode-theme-audit 0.3.0. The
// script downloads its .tgz from npm, checks its SHA-512 against the integrity that npm published, installs it in a
// temporary folder with the dependencies of package-lock.json at the time, and runs it with this Node.js.
//
//   node scripts/golden.ts                     Run each scenario twice with 0.3.0 (both runs must give the same exit
//                                              code and bytes), then write test/data/golden/0.3.0/ again
//   node scripts/golden.ts --check             The same, but compare with the files of test/data/golden/0.3.0/
//                                              instead of writing them
//   node scripts/golden.ts --compare <input>... [--out <folder>]
//                                              Run 0.3.0 and the sources on each input (theme file, extension folder
//                                              or .vsix): the text, JSON and Markdown reports in both modes, and the
//                                              maintainer review in strict mode. Print only whether the sources give
//                                              the exit code and the bytes of 0.3.0, with what test/golden-rules.ts
//                                              declares in general mode, as 0.3.0 itself would write it but for the
//                                              texts that it declares too, and with the notes that REVIEW_NOTES
//                                              declares in the review. With --out, write both outputs of each
//                                              difference into that folder, which must be outside the repository.
//                                              For a private corpus: the printed lines name no theme, no input and no
//                                              result.

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { extractVsix } from '../src/vsix.ts';
import { expectedOutput, expectedReport, reportDifferences, unusedRules } from '../test/golden-control.ts';
import type { Expected, PathOf, Writers } from '../test/golden-control.ts';
import { RULES, SYNTAX_CHANGES, TEXT_CHANGES } from '../test/golden-rules.ts';
import { withReviewReplacements, withoutReviewAdditions } from '../test/golden-review.ts';
import {
  CWD, GOLDEN, MANIFEST, MAX_BYTES, MEASURE_TOLERANCE, REFERENCE, REVIEW_NOTES, ROOT, SCENARIOS, commandCwd, compareOutput, environment, firstDifference, pool, readManifest,
  run, storedOutput, storedText, sameEnvironment, withCwdPlaceholder, withReferenceVersion, withReviewNotes, writeOutput,
} from '../test/golden.ts';
import type { Manifest, ReportFormat, Run, Scenario, Stdout, StoredOutput } from '../test/golden.ts';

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

/** Downloads 0.3.0 from npm, checks its integrity, and installs it in a temporary folder: the path of its command. */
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

/** What 0.3.0 writes for a scenario, run twice: a difference between both runs throws. */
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

/** The manifest of the reference outputs, and the text of each file. */
function references(results: readonly Run[]): { manifest: Manifest; files: Map<string, string> } {
  const files = new Map<string, string>();
  const scenarios: Manifest['scenarios'] = {};
  const store = (name: string, text: string): StoredOutput => {
    const output = storedOutput(name, text);
    if (output.file !== undefined) files.set(output.file, text);
    return output;
  };
  SCENARIOS.forEach((scenario, index) => {
    const result = results[index];
    if (!result) throw new Error(`${scenario.name}: no result`);
    scenarios[scenario.name] = {
      args: [...scenario.args], cwd: scenario.cwd, exitCode: result.exitCode,
      stdout: store(`${scenario.name}.stdout`, result.stdout), stderr: store(`${scenario.name}.stderr`, result.stderr),
    };
  });
  const manifest: Manifest = {
    description: `The outputs of the published ${REFERENCE.name} ${REFERENCE.version} for the scenarios of test/golden.ts, written by scripts/golden.ts: the exit code, and for stdout and stderr their size in UTF-8 bytes, their SHA-256 and the file that holds them, unless they are empty. A file whose name ends with .br holds an output over ${String(MAX_BYTES)} bytes, compressed with Brotli. In stderr, ${CWD} stands for the folder where the command ran.`,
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
    const same = JSON.stringify([old.args, old.cwd, old.exitCode]) === JSON.stringify([now.args, now.cwd, now.exitCode])
      && storedText(old.stderr) === generated(now.stderr) && compareOutput(before, after, scenario.stdout === 'json', exact).same;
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
  for (const [file, text] of files) writeOutput(file, text);
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`wrote ${relative(ROOT, MANIFEST)} and ${String(files.size)} outputs`);
  return 0;
}

/** What --compare runs on each input: the rules apply to the reports of general mode, and the notes to the review. */
interface Variant {
  label: string;
  args: readonly string[];
  stdout: Stdout;
  general?: ReportFormat;
}

const FORMATS = ['text', 'json', 'markdown'] as const;
const VARIANTS: readonly Variant[] = [
  ...FORMATS.map((format) => ({ label: `general ${format}`, args: [`--format=${format}`], stdout: format, general: format })),
  ...FORMATS.map((format) => ({ label: `strict ${format}`, args: ['--strict', `--format=${format}`], stdout: format })),
  { label: 'strict review', args: ['--strict', '--profile=maintainer'], stdout: 'review' },
];

/** An output of the sources, with the version of 0.3.0; undefined when the version is not where the format writes it. */
function converted(result: Run, stdout: Stdout, version: string): string | undefined {
  try {
    return withReferenceVersion(result.stdout, result.stdout === '' ? 'plain' : stdout, version);
  } catch {
    return undefined;
  }
}

/** The functions of 0.3.0 that write the text and Markdown reports, from the package of npm. */
async function publishedWriters(cli: string): Promise<Writers> {
  const published = await import(pathToFileURL(join(dirname(cli), 'index.js')).href) as { textReport: Writers['text']; markdownReport: Writers['markdown'] };
  return { text: published.textReport, markdown: published.markdownReport };
}

/** Where the files that the reports name for an input are: those of a .vsix are extracted, when a rule needs them. */
async function pathsOf(input: string, temp: string): Promise<PathOf> {
  const path = resolve(input);
  if (RULES.length + SYNTAX_CHANGES.length === 0 || extname(path).toLowerCase() !== '.vsix' || !existsSync(path) || !statSync(path).isFile()) return (name) => resolve(name);
  await extractVsix(path, temp);
  const prefix = `${relative(process.cwd(), path).split(sep).join('/')}/extension/`;
  return (name) => (name.startsWith(prefix) ? join(temp, name.slice(prefix.length)) : resolve(name));
}

/** How a run compares with what 0.3.0 wrote: the same, the same with the changes that the rules declare, or different. */
interface Comparison {
  variant: Variant;
  old: Run;
  now: Run;
  result: 'identical' | 'declared' | 'different';
  /** For --out: what differs from the output expected, in a report of general mode or in the review. */
  why: string[];
}

function compareRun(variant: Variant, old: Run, now: Run, expected: Expected | Error | undefined, published: Writers, version: string): Comparison {
  const output = converted(now, variant.stdout, version);
  const identical = old.exitCode === now.exitCode && old.stdout === output && old.stderr === now.stderr;
  const is = (result: Comparison['result'], why: string[] = []): Comparison => ({ variant, old, now, result, why });
  if (variant.stdout === 'review') {
    try {
      const wanted = withReviewReplacements(withReviewNotes(old.stdout));
      const checked = output === undefined ? undefined : withoutReviewAdditions(output);
      if (old.exitCode === now.exitCode && wanted === checked && old.stderr === now.stderr) return is(identical ? 'identical' : 'declared');
      return is('different', checked === undefined || checked === wanted ? [] : [`the review is not the one expected, at ${firstDifference(wanted, checked)}`]);
    } catch (error) {
      return is('different', [error instanceof Error ? error.message : String(error)]);
    }
  }
  if (variant.general === undefined || expected === undefined) return is(identical ? 'identical' : 'different');
  if (expected instanceof Error) return is('different', [expected.message]);
  try {
    const wanted = expectedOutput(expected, variant.general, old.stdout, { published });
    if (expected.exitCode === now.exitCode && wanted === output && old.stderr === now.stderr) return is(identical ? 'identical' : 'declared');
    if (output === undefined || output === wanted) return is('different');
    return is('different', variant.general === 'json' ? reportDifferences(expected, output) : [`the ${variant.general} report is not the one expected, at ${firstDifference(wanted, output)}`]);
  } catch (error) {
    return is('different', [error instanceof Error ? error.message : String(error)]);
  }
}

async function compare(cli: string, temp: string, out: string | undefined): Promise<number> {
  const version = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
  if (out !== undefined) mkdirSync(out, { recursive: true });
  const published = await publishedWriters(cli);
  console.log(`sources ${version} against ${REFERENCE.version}, with ${RULES.length + SYNTAX_CHANGES.length === 0 ? 'no declared change' : `${String(RULES.length)} rules and ${String(SYNTAX_CHANGES.length)} syntax changes`}`);
  const counts = { identical: 0, declared: 0, different: 0 };
  const reports: Expected[] = [];
  const reviews: string[] = [];
  for (const [index, input] of inputs.entries()) {
    const label = `input ${String(index + 1)} of ${String(inputs.length)}`;
    const runs = await pool(VARIANTS.map(({ args }) => async () => ({
      old: await run(cli, [input, ...args], process.cwd()), now: await run(SOURCES, [input, ...args], process.cwd()),
    })), LIMIT);
    // Every report of general mode follows from the JSON report, unless the command stopped without one
    const json = runs[VARIANTS.findIndex((variant) => variant.general === 'json')]?.old.stdout ?? '';
    const extracted = join(temp, 'extracted');
    let expected: Expected | Error | undefined;
    try {
      if (json !== '') expected = expectedReport(json, RULES, await pathsOf(input, extracted), SYNTAX_CHANGES);
    } catch (error) {
      expected = error instanceof Error ? error : new Error(String(error));
    } finally {
      rmSync(extracted, { recursive: true, force: true });
    }
    if (expected !== undefined && !(expected instanceof Error)) reports.push(expected);
    const results = VARIANTS.flatMap((variant, i) => {
      const both = runs[i];
      return both ? [compareRun(variant, both.old, both.now, expected, published, version)] : [];
    });
    const of = (result: Comparison['result']) => results.filter((r) => r.result === result);
    for (const result of ['identical', 'declared', 'different'] as const) counts[result] += of(result).length;
    reviews.push(...of('declared').filter(({ variant }) => variant.stdout === 'review').map(({ now }) => now.stdout));
    console.log([
      `${label}: ${String(of('identical').length)} of ${String(results.length)} runs identical`,
      ...(of('declared').length > 0 ? [`${String(of('declared').length)} with declared changes only`] : []),
      ...(of('different').length > 0 ? [`differs: ${of('different').map((r) => r.variant.label).join(', ')}`] : []),
    ].join('; '));
    if (out !== undefined) {
      for (const { variant, old, now, why } of of('different')) {
        const base = join(out, `${String(index + 1)}-${variant.label.replace(' ', '-')}`);
        for (const [name, result] of [[REFERENCE.version, old], ['now', now]] as const) {
          writeFileSync(`${base}.${name}.stdout`, result.stdout);
          writeFileSync(`${base}.${name}.stderr`, `${result.stderr}${result.stderr === '' ? '' : '\n'}exit code ${String(result.exitCode)}\n`);
        }
        if (why.length > 0) writeFileSync(`${base}.differences.txt`, `${why.join('\n')}\n`);
      }
    }
  }
  const total = counts.identical + counts.declared + counts.different;
  console.log(`${String(total)} runs: ${String(counts.identical)} identical, ${String(counts.declared)} with declared changes only, ${String(counts.different)} different`);
  // The results that the rules change here, by task: the inputs need not exercise every rule, as the golden tests do
  const tasks = new Map<string, number>();
  for (const { changed } of reports) {
    for (const [rule, results] of changed) {
      const task = 'changes' in rule ? `${rule.task}, ${rule.changes}` : rule.task;
      tasks.set(task, (tasks.get(task) ?? 0) + results);
    }
  }
  for (const [task, results] of tasks) console.log(`${task}: ${String(results)} results`);
  for (const { task, about } of TEXT_CHANGES) {
    const themes = reports.flatMap(({ report }) => report.themes).filter(({ checks }) => checks?.some(about) === true).length;
    if (themes > 0) console.log(`${task}: another text in the text and Markdown reports of ${String(themes)} themes`);
  }
  for (const { task, note } of REVIEW_NOTES) {
    const added = reviews.reduce((sum, review) => sum + review.split(note).length - 1, 0);
    if (added > 0) console.log(`${task}: ${String(added)} notes in the strict reviews`);
  }
  const unused = unusedRules(RULES, reports).length;
  if (unused > 0) console.log(`${String(unused)} of ${String(RULES.length)} rules change no result of these inputs`);
  const unusedSyntax = unusedRules(SYNTAX_CHANGES, reports).length;
  if (unusedSyntax > 0) console.log(`${String(unusedSyntax)} of ${String(SYNTAX_CHANGES.length)} syntax changes change no result of these inputs`);
  return counts.different === 0 ? 0 : 1;
}

const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-golden-'));
try {
  const cli = installReference(temp);
  process.exitCode = options.compare === true ? await compare(cli, temp, options.out) : await writeReferences(cli, options.check === true);
} catch (error) {
  process.stderr.write(`golden: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
