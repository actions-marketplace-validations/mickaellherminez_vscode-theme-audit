// Golden tests: for each scenario of test/golden.ts, the command, run from its sources, gives the exit code of the
// published vscode-theme-audit 0.3.0 and writes the same bytes on stdout and stderr, with the changes that are declared:
// the rules and the text changes of test/golden-rules.ts for the reports of general mode, INTENDED_CHANGES for the
// maintainer review, the help and the messages, and nothing for the reports of strict mode. Two differences only are
// replaced, each where it is checked: the version of the tool, at the places where each format writes it, and the folder
// where the command runs, at the start of the absolute paths of stderr. `node scripts/golden.ts` writes the references
// again; a change of a public behavior on purpose is explained in its pull request (see CONTRIBUTING).
// test/golden-control.test.ts tests the rules.

import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';

import { maintainerReport } from '../src/maintainer.ts';
import { auditInputsWithDetails } from '../src/report.ts';
import { expectedOutput, expectedReport, reportDifferences, unusedRules, unusedTextChanges } from './golden-control.ts';
import type { Expected } from './golden-control.ts';
import { RULES, SYNTAX_CHANGES, TEXT_CHANGES } from './golden-rules.ts';
import { withReviewReplacements, withoutReviewAdditions } from './golden-review.ts';
import {
  GOLDEN, INTENDED_CHANGES, MAX_BYTES, MEASURES, MEASURE_TOLERANCE, REFERENCE, REVIEW_NOTES, ROOT, SCENARIOS, commandCwd, compareJson,
  compareOutput, firstDifference, generalFormat, intendedChangeProblem, jsonScenario, readManifest, run, sameEnvironment,
  sha256, storedText, withCwdPlaceholder, withIntendedChanges, withReferenceVersion, withReviewNotes,
} from './golden.ts';
import type { IntendedChange, Run, Scenario } from './golden.ts';

const manifest = readManifest();
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
const CLI = join(ROOT, 'src', 'cli.ts');
/** Where the references were written, the JSON reports are compared byte for byte. */
const exact = sameEnvironment(manifest.environment);

function named(name: string): Scenario {
  const scenario = SCENARIOS.find((s) => s.name === name);
  assert.ok(scenario, name);
  return scenario;
}

/** What the reference gives for a scenario. */
function reference(scenario: Scenario): Run {
  const entry = manifest.scenarios[scenario.name];
  assert.ok(entry, `${scenario.name} is not in ${GOLDEN}`);
  return { exitCode: entry.exitCode, stdout: storedText(entry.stdout), stderr: storedText(entry.stderr) };
}

const GENERAL = SCENARIOS.filter((scenario) => generalFormat(scenario) !== undefined);

/** What the rules make of the JSON report of the reference, for the audit of each scenario of general mode. */
const audits = new Map<string, Expected>();
function audit(scenario: Scenario): Expected {
  const json = jsonScenario(scenario);
  let expected = audits.get(json.name);
  if (expected === undefined) {
    expected = expectedReport(reference(json).stdout, RULES, (name) => resolve(ROOT, json.cwd, name), SYNTAX_CHANGES);
    audits.set(json.name, expected);
  }
  return expected;
}

/** What the sources must give for a scenario: what the reference gives, with the declared changes. */
function expectedRun(scenario: Scenario): Run {
  const { exitCode, ...outputs } = reference(scenario);
  const format = generalFormat(scenario);
  if (format === undefined) return { exitCode, ...withIntendedChanges(scenario.name, outputs) };
  const expected = audit(scenario);
  return { exitCode: expected.exitCode, stdout: expectedOutput(expected, format, outputs.stdout), stderr: outputs.stderr };
}

test(`the references are the outputs of ${REFERENCE.name} ${REFERENCE.version} from npm, for exactly these scenarios`, () => {
  assert.deepEqual(manifest.reference, { ...REFERENCE, dependencies: { ...REFERENCE.dependencies } });
  assert.deepEqual(Object.keys(manifest.scenarios), SCENARIOS.map((scenario) => scenario.name));
  for (const scenario of SCENARIOS) {
    const entry = manifest.scenarios[scenario.name];
    assert.ok(entry);
    assert.deepEqual({ args: entry.args, cwd: entry.cwd, exitCode: entry.exitCode }, { args: scenario.args, cwd: scenario.cwd, exitCode: scenario.exitCode }, scenario.name);
    for (const output of [entry.stdout, entry.stderr]) {
      assert.equal(output.file === undefined, output.bytes === 0, `${scenario.name}: every output is stored, unless it is empty`);
      if (output.file !== undefined) {
        assert.equal(output.file.endsWith('.br'), output.bytes > MAX_BYTES, `${output.file}: compressed only over ${String(MAX_BYTES)} bytes`);
        assert.ok(statSync(join(GOLDEN, output.file)).size <= MAX_BYTES, `${output.file}: over ${String(MAX_BYTES)} bytes`);
      }
      const text = storedText(output);
      assert.deepEqual({ bytes: Buffer.byteLength(text, 'utf8'), sha256: sha256(text) }, { bytes: output.bytes, sha256: output.sha256 }, `${output.file ?? scenario.name}: changed by hand`);
    }
  }
});

test('the version of the tool is replaced at its places only', async () => {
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
  // A review gives it five times: the one that another version would write becomes the one of the reference
  const scenario = named('variety-review-strict');
  const inputs = scenario.args.filter((arg) => arg.startsWith('test/'));
  const { report, details } = await auditInputsWithDetails(inputs, { strict: true, version: '9.8.7', cwd: ROOT, fingerprint: true });
  const review = maintainerReport(report, details);
  assert.equal(review.split('9.8.7').length - 1, 5);
  assert.equal(withReferenceVersion(withoutReviewAdditions(review), 'review', '9.8.7'), withIntendedChanges(scenario.name, reference(scenario)).stdout);
  // One more place keeps the version, and one less is refused
  assert.match(withReferenceVersion(`${review}9.8.7\n`, 'review', '9.8.7'), /\n9\.8\.7\n$/);
  for (const place of ['`9.8.7`', '/blob/v9.8.7/', 'npx vscode-theme-audit@9.8.7 ']) {
    assert.ok(review.includes(place));
    assert.throws(() => withReferenceVersion(review.replace(place, ''), 'review', '9.8.7'), /the review output does not give the version 9\.8\.7/, place);
  }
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
  const { same, differing, largest, problem } = compareOutput(expected, actual, json, exact);
  if (same) {
    t.diagnostic(`${name}: ${String(differing)} measures differ from ${REFERENCE.version} in their last digits, by ${String(largest)} of their value at most, with Node.js ${process.version} on ${process.platform}`);
    return;
  }
  let note = json ? ` (${String(problem)}${exact ? ': the tests run where the references were written' : ''})` : '';
  // A truncated Markdown report keeps whole lines up to 60,000 bytes: a version of another length can move its end
  if (version.length !== REFERENCE.version.length) note += ` (the version ${version} is not as long as ${REFERENCE.version})`;
  assert.fail(`${name} differs from ${REFERENCE.version}${note} at ${firstDifference(expected, actual)}`);
}

/** Runs a scenario with these arguments, and compares its exit code and outputs with those that the sources must give. */
async function check(t: TestContext, scenario: Scenario, args: readonly string[]): Promise<void> {
  const expected = expectedRun(scenario);
  const folder = join(ROOT, scenario.cwd);
  const result = await run(CLI, args, folder);
  // In general mode, the results that differ say more than an exit code or a line
  const found = generalFormat(scenario) === 'json' && result.stdout !== '' ? reportDifferences(audit(scenario), result.stdout) : [];
  assert.deepEqual(found.slice(0, 10), [], `${scenario.name} differs from ${REFERENCE.version} by ${String(found.length)} results, the first 10 of them here`);
  assert.equal(result.exitCode, expected.exitCode, `exit code; stderr: ${result.stderr}`);
  const stdout = scenario.stdout === 'review' ? withoutReviewAdditions(result.stdout) : result.stdout;
  assertSame(t, `${scenario.name}: stdout`, withReferenceVersion(stdout, scenario.stdout, version), expected.stdout, scenario.stdout === 'json');
  assertSame(t, `${scenario.name}: stderr`, withCwdPlaceholder(result.stderr, commandCwd(folder)), expected.stderr, false);
}

const shown = (args: readonly string[]) => args.map((arg) => (arg === '' || /\s/.test(arg) ? JSON.stringify(arg) : arg)).join(' ');
const where = (scenario: Scenario) => (scenario.cwd === '.' ? '' : ` (in ${scenario.cwd})`);

test(`without a rule, the control expects the outputs and the exit codes of ${REFERENCE.version} in general mode`, () => {
  assert.equal(GENERAL.length, 29);
  for (const scenario of GENERAL) {
    const { exitCode, stdout } = reference(scenario);
    const json = jsonScenario(scenario);
    const expected = expectedReport(reference(json).stdout, [], () => assert.fail('no file is read without a rule'));
    const format = generalFormat(scenario);
    assert.ok(format);
    assert.deepEqual({ exitCode: expected.exitCode, ruled: expected.ruled.size, changed: expected.changed.size }, { exitCode, ruled: 0, changed: 0 }, scenario.name);
    assert.ok(expectedOutput(expected, format, stdout) === stdout, scenario.name);
  }
});

test('each rule changes a result of the scenarios, so that they show whether the sources apply it', () => {
  assert.deepEqual(unusedRules(RULES, GENERAL.map(audit)).map(({ task, before }) => `${task}: ${before}`), []);
  assert.deepEqual(unusedRules(SYNTAX_CHANGES, GENERAL.map(audit)).map(({ task, changes }) => `${task}: ${changes}`), []);
});

test('each text change is about a result of the scenarios, in the text and Markdown reports', () => {
  for (const format of ['text', 'markdown'] as const) {
    assert.deepEqual(unusedTextChanges(TEXT_CHANGES, GENERAL.filter((scenario) => generalFormat(scenario) === format).map(audit)).map(({ task }) => task), [], format);
  }
});

test('each intended change is about the maintainer review, the help or a message, and names the scenarios that write it', () => {
  const problem = (change: IntendedChange) => intendedChangeProblem(change, reference);
  for (const change of INTENDED_CHANGES) assert.equal(problem(change), undefined, change.why);

  // Changes written for this test
  const scenarios = ['oracle-review-strict', 'surfaces-review-strict', '365-review-strict', 'variety-review-strict'];
  const title = { why: 'another title', before: '\n## Methodology and limitations\n', after: '\n## How it was measured\n', scenarios };
  assert.equal(problem(title), undefined);
  for (const name of scenarios) {
    const { stdout } = reference(named(name));
    const [start, end, ...others] = stdout.split(title.before);
    assert.ok(start !== undefined && end !== undefined && others.length === 0);
    assert.deepEqual(withIntendedChanges(name, { stdout, stderr: '' }, [title]), { stdout: `${start}${title.after}${end}`, stderr: '' });
    // Another scenario stays as it is
    assert.deepEqual(withIntendedChanges('help', { stdout, stderr: '' }, [title]), { stdout, stderr: '' });
    // Found twice in an output, in both outputs, or not at all
    for (const outputs of [{ stdout: stdout + title.before, stderr: '' }, { stdout, stderr: title.before }, { stdout: '', stderr: '' }]) {
      assert.throws(() => withIntendedChanges(name, outputs, [title]), /does not write once what this change replaces \(another title\)/);
    }
  }
  assert.match(String(problem({ ...title, after: title.before })), /changes nothing/);
  assert.match(String(problem({ ...title, scenarios: scenarios.slice(1) })), /the references that write it are those of oracle-review-strict, surfaces-review-strict, 365-review-strict, variety-review-strict, not surfaces-review-strict, 365-review-strict, variety-review-strict/);
  // The reports have rules in general mode, and do not change in strict mode
  assert.match(String(problem({ ...title, scenarios: ['oracle-text', 'oracle-text-strict', ...scenarios] })), /it names reports.*: oracle-text, oracle-text-strict$/);
});

test('the notes of the review, declared for any input of --compare, are the intended changes of the scenarios', () => {
  const reviews = SCENARIOS.filter(({ stdout }) => stdout === 'review').map((scenario) => ({ name: scenario.name, outputs: reference(scenario) }));
  for (const { name, outputs } of reviews) assert.equal(withReviewReplacements(withReviewNotes(outputs.stdout)), withIntendedChanges(name, outputs).stdout, name);
  // Each check of a note is in a scenario: the test above shows that the sources write it
  for (const note of REVIEW_NOTES) {
    for (const check of note.checks) {
      assert.deepEqual(reviews.filter(({ outputs: { stdout } }) => withReviewNotes(stdout, [{ ...note, checks: [check] }]) !== stdout).map(({ name }) => name), ['surfaces-review-strict'], check);
    }
  }

  const note = { task: 'a task', why: 'a reason', checks: ['Text: a', 'Text: b'], note: 'A note.' };
  const colors = '`#111111` `a.foreground` (set by the theme)<br>`#000000` `a.background` (set by the theme) |';
  const row = (checks: string, more = '') => `| ${checks}<br>Debug: **1.11:1**, minimum 4.5:1<br>WCAG 1.4.3${more} | ${colors}`;
  // Once at the end of the first cell of each row about one of its checks, alone or with others
  for (const checks of ['`Text: a`', '`Text: b`', '`Text: a`, `Text: b`', '`Text: 0`, `Text: b`']) {
    assert.equal(withReviewNotes(`before\n${row(checks)}\nafter\n`, [note]), `before\n${row(checks, '<br>A note.')}\nafter\n`, checks);
  }
  // Nowhere else: another check, even with a close name, the same name in a paragraph, or a row without a measure
  for (const line of [row('`Text: ab`'), row('`Text: a selected`'), row('Text: a'), 'About `Text: a`<br>Debug | x |', '| `Text: a` | `Text: b`<br>x |', '| Debug<br>`Text: a` | x |', '| --- | --- |']) {
    assert.equal(withReviewNotes(line, [note]), line, line);
  }
});

describe(`the command writes what ${REFERENCE.name} ${REFERENCE.version} wrote`, { concurrency: availableParallelism() }, () => {
  for (const scenario of SCENARIOS) {
    test(`${scenario.name}: vscode-theme-audit ${shown(scenario.args)}${where(scenario)}`, (t) => check(t, scenario, scenario.args));
  }
});

// The ci profile is the default: given explicitly, in either form, it writes the same outputs, with the same exit codes
describe(`with --profile ci, the command writes what ${REFERENCE.name} ${REFERENCE.version} wrote`, { concurrency: availableParallelism() }, () => {
  for (const [index, scenario] of SCENARIOS.filter(({ stdout }) => stdout !== 'review').entries()) {
    const args = [...scenario.args, ...(index % 2 === 0 ? ['--profile', 'ci'] : ['--profile=ci'])];
    test(`${scenario.name}: vscode-theme-audit ${shown(args)}${where(scenario)}`, (t) => check(t, scenario, args));
  }
});
