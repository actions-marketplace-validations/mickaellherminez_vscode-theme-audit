// Golden tests: for each scenario of test/golden.ts, the command, run from its sources, gives the exit code of the
// published vscode-theme-audit 0.2.1 and writes the same bytes on stdout and stderr. Two differences only are
// replaced, each at one place: the version of the tool, where each format writes it, and the folder where the command
// runs, at the start of the absolute paths of stderr. `node scripts/golden.ts` writes the references again; a change
// of a public behavior on purpose is explained in its pull request (see CONTRIBUTING).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';

import {
  GOLDEN, INTENDED_CHANGES, MAX_BYTES, MEASURES, MEASURE_TOLERANCE, REFERENCE, ROOT, SCENARIOS, commandCwd, compareJson,
  firstDifference, readManifest, run, sameEnvironment, sha256, storedText, withCwdPlaceholder, withIntendedChanges,
  withReferenceVersion,
} from './golden.ts';
import type { Scenario } from './golden.ts';

const manifest = readManifest();
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
const CLI = join(ROOT, 'src', 'cli.ts');
/** Where the references were written, the JSON reports are compared byte for byte. */
const exact = sameEnvironment(manifest.environment);

test(`the references are the outputs of ${REFERENCE.name} ${REFERENCE.version} from npm, for exactly these scenarios`, () => {
  assert.deepEqual(manifest.reference, { ...REFERENCE, dependencies: { ...REFERENCE.dependencies } });
  assert.deepEqual(Object.keys(manifest.scenarios), SCENARIOS.map((scenario) => scenario.name));
  for (const scenario of SCENARIOS) {
    const entry = manifest.scenarios[scenario.name];
    assert.ok(entry);
    assert.deepEqual({ args: entry.args, cwd: entry.cwd, exitCode: entry.exitCode }, { args: scenario.args, cwd: scenario.cwd, exitCode: scenario.exitCode }, scenario.name);
    for (const output of [entry.stdout, entry.stderr]) {
      assert.equal(output.file === undefined, output.bytes === 0, `${scenario.name}: every output is stored, unless it is empty`);
      assert.ok(output.bytes <= MAX_BYTES, `${scenario.name}: ${String(output.bytes)} bytes`);
      const text = storedText(output);
      assert.deepEqual({ bytes: Buffer.byteLength(text, 'utf8'), sha256: sha256(text) }, { bytes: output.bytes, sha256: output.sha256 }, `${output.file ?? scenario.name}: changed by hand`);
    }
  }
});

test('the version of the tool is replaced at its place only', () => {
  const text = 'vscode-theme-audit 9.8.7, colors of VS Code 1.147.0\n\nOracle Dark 9.8.7\n';
  assert.equal(withReferenceVersion(text, 'text', '9.8.7'), `vscode-theme-audit ${REFERENCE.version}, colors of VS Code 1.147.0\n\nOracle Dark 9.8.7\n`);
  assert.throws(() => withReferenceVersion(`x\n${text}`, 'text', '9.8.7'), /does not give the version 9\.8\.7 once/);
  const markdown = '# vscode-theme-audit\n\nTool version: 9&#46;8&#46;7&#45;rc&#46;1. Colors of VS Code 1&#46;147&#46;0.\n';
  const escaped = REFERENCE.version.replaceAll('.', '&#46;');
  assert.equal(withReferenceVersion(markdown, 'markdown', '9.8.7-rc.1'), `# vscode-theme-audit\n\nTool version: ${escaped}. Colors of VS Code 1&#46;147&#46;0.\n`);
  assert.throws(() => withReferenceVersion(markdown + markdown, 'markdown', '9.8.7-rc.1'), /once/);
  assert.equal(withReferenceVersion('9.8.7\n', 'version', '9.8.7'), `${REFERENCE.version}\n`);
  assert.throws(() => withReferenceVersion('9.8.7 \n', 'version', '9.8.7'), /once/);
  assert.equal(withReferenceVersion('Usage 9.8.7', 'plain', '9.8.7'), 'Usage 9.8.7');
});

test('only the measures of a JSON report may differ, in their last digits, and only outside the reference environment', (t) => {
  const reference = `{
  "format": 1,
  "minimumDeltaE2000": 7,
  "thresholds": { "text": 4.32 },
  "checks": [{ "label": "Line numbers", "value": 4.317608886674965, "minimum": 4.32, "status": "fail" }],
  "distinctions": [{ "pair": ["keyword", "function"], "deltaE2000": 0, "cie76": 6.0154, "colors": ["#1E1E1E", "#D4D4D4"], "status": "fail" }],
  "variety": [{ "pairs": [{ "deltaE": 8.051429570996813 }], "meanDeltaE2000": 20.5959845829822 }],
  "summary": { "checks": 262, "failures": 15 }
}
`;
  const change = (from: string, to: string) => compareJson(reference, reference.replace(from, to));
  assert.deepEqual(compareJson(reference, reference), { same: true, differing: 0, largest: 0 });
  // The last digits of the measures, as between Node.js 22 and 24
  const lastDigits: [string, string][] = [
    ['4.317608886674965', '4.317608886674966'], ['6.0154', '6.015400000000001'], ['8.051429570996813', '8.051429570996815'], ['20.5959845829822', '20.595984582982265'],
  ];
  for (const [from, to] of lastDigits) {
    const result = change(from, to);
    assert.ok(result.same && result.differing === 1 && result.largest > 0 && result.largest <= MEASURE_TOLERANCE, `${from} -> ${to}`);
  }
  const refused: [string, string][] = [
    // A measure that moves more than the tolerance, or away from 0: no absolute tolerance
    ['4.317608886674965', '4.3176088866'], ['"deltaE2000": 0,', '"deltaE2000": 1e-300,'], ['"deltaE2000": 0,', '"deltaE2000": 0.0,'],
    // A minimum, a threshold, the ΔE2000 of the rule or a count, even by less than the tolerance
    ['"minimum": 4.32', '"minimum": 4.320000000000001'], ['"text": 4.32', '"text": 4.320000000000001'],
    ['"minimumDeltaE2000": 7', '"minimumDeltaE2000": 7.000000000000001'], ['"checks": 262', '"checks": 263'], ['"format": 1', '"format": 2'],
    // A status near the minimum, even when its measure stays within the tolerance
    ['"status": "fail" }],\n  "distinctions"', '"status": "pass" }],\n  "distinctions"'],
    // A color, a label, a key, or a number more
    ['#1E1E1E', '#1E1E1F'], ['Line numbers', 'Line number'], ['"cie76"', '"cie94"'], ['"checks": 262', '"checks": 262, "more": 1'],
  ];
  for (const [from, to] of refused) assert.equal(change(from, to).same, false, `${from} -> ${to}`);
  // The measure of a check that crosses its minimum by less than the tolerance changes its status too: refused for the status
  const crossing = reference.replace('"value": 4.317608886674965, "minimum": 4.32, "status": "fail"', '"value": 4.32, "minimum": 4.32, "status": "pass"');
  const crossed = crossing.replace('"value": 4.32,', '"value": 4.319999999999999,').replace('"status": "pass" }],', '"status": "fail" }],');
  assert.equal(compareJson(crossing, crossed).same, false);
  assert.equal(compareJson(crossing, crossing.replace('"value": 4.32,', '"value": 4.320000000000001,')).same, true);
  assert.deepEqual([...MEASURES].sort(), ['cie76', 'deltaE', 'deltaE2000', 'meanDeltaE2000', 'value']);
  t.diagnostic(exact
    ? `same environment as the references (${manifest.environment.platform} ${manifest.environment.arch}, V8 ${manifest.environment.v8}): JSON reports compared byte for byte`
    : `references written on ${manifest.environment.platform} ${manifest.environment.arch}, Node.js ${manifest.environment.node}: measures of the JSON reports compared within ${String(MEASURE_TOLERANCE)}`);
});

/** Fails when an output differs from what the sources must write, at the first line that differs. */
function assertSame(t: TestContext, name: string, actual: string, expected: string, json: boolean): void {
  if (actual === expected) return;
  let note = '';
  if (json && !exact) {
    const { same, differing, largest, problem } = compareJson(expected, actual);
    if (same) {
      t.diagnostic(`${name}: ${String(differing)} measures differ from ${REFERENCE.version} in their last digits, by ${String(largest)} of their value at most, with Node.js ${process.version} on ${process.platform}`);
      return;
    }
    note = ` (${String(problem)})`;
  } else if (json) {
    note = ' (byte for byte: the tests run where the references were written)';
  }
  // A truncated Markdown report keeps whole lines up to 60,000 bytes: a version of another length can move its end
  if (version.length !== REFERENCE.version.length) note += ` (the version ${version} is not as long as ${REFERENCE.version})`;
  assert.fail(`${name} differs from ${REFERENCE.version}${note} at ${firstDifference(expected, actual)}`);
}

/** Runs a scenario with these arguments, and compares its exit code and outputs with those of the reference. */
async function check(t: TestContext, scenario: Scenario, args: readonly string[]): Promise<void> {
  const entry = manifest.scenarios[scenario.name];
  assert.ok(entry, `${scenario.name} is not in ${GOLDEN}`);
  const expected = withIntendedChanges(scenario.name, { stdout: storedText(entry.stdout), stderr: storedText(entry.stderr) });
  const folder = join(ROOT, scenario.cwd);
  const result = await run(CLI, args, folder);
  assert.equal(result.exitCode, entry.exitCode, `exit code; stderr: ${result.stderr}`);
  assertSame(t, `${scenario.name}: stdout`, withReferenceVersion(result.stdout, scenario.stdout, version), expected.stdout, scenario.stdout === 'json');
  assertSame(t, `${scenario.name}: stderr`, withCwdPlaceholder(result.stderr, commandCwd(folder)), expected.stderr, false);
}

const shown = (args: readonly string[]) => args.map((arg) => (arg === '' || /\s/.test(arg) ? JSON.stringify(arg) : arg)).join(' ');
const where = (scenario: Scenario) => (scenario.cwd === '.' ? '' : ` (in ${scenario.cwd})`);

test('each intended change names exactly the scenarios whose references write what it replaces', () => {
  for (const change of INTENDED_CHANGES) {
    const writing = SCENARIOS.filter((scenario) => {
      const entry = manifest.scenarios[scenario.name];
      return entry !== undefined && (storedText(entry.stdout).includes(change.before) || storedText(entry.stderr).includes(change.before));
    }).map((scenario) => scenario.name);
    assert.deepEqual(writing, [...change.scenarios], change.why);
    assert.notEqual(change.before, change.after);
  }
});

describe(`the command writes what ${REFERENCE.name} ${REFERENCE.version} wrote`, { concurrency: availableParallelism() }, () => {
  for (const scenario of SCENARIOS) {
    test(`${scenario.name}: vscode-theme-audit ${shown(scenario.args)}${where(scenario)}`, (t) => check(t, scenario, scenario.args));
  }
});

// The ci profile is the default: given explicitly, in either form, it writes the same outputs, with the same exit codes
describe(`with --profile ci, the command writes what ${REFERENCE.name} ${REFERENCE.version} wrote`, { concurrency: availableParallelism() }, () => {
  for (const [index, scenario] of SCENARIOS.entries()) {
    const args = [...scenario.args, ...(index % 2 === 0 ? ['--profile', 'ci'] : ['--profile=ci'])];
    test(`${scenario.name}: vscode-theme-audit ${shown(args)}${where(scenario)}`, (t) => check(t, scenario, args));
  }
});
