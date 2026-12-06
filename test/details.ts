// Checks the details of an audit (src/details.ts) without the code that fills them: each step that a color is said to
// take is taken again, from the files of the theme and the public functions of the package, and must give the color of
// the next step, then the one of the result. A wrong key, file, rule, composition or order cannot pass.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parse as parseJsonc } from 'jsonc-parser';

import { terminalColor } from '../src/audit.ts';
import type { Check, Distinction, ThemeAudit } from '../src/audit.ts';
import { contrast, over, parse } from '../src/color.ts';
import { WorkbenchColors } from '../src/colors.ts';
import type { ColorRegistry } from '../src/colors.ts';
import { CRITERIA } from '../src/details.ts';
import type { AuditDetails, CheckDetails, ColorSource, Minimum, TracedColor } from '../src/details.ts';
import { deltaE, deltaE2000 } from '../src/difference.ts';
import { VIEWS } from '../src/simulation.ts';
import type { Simulation } from '../src/simulation.ts';
import { readColor } from '../src/theme.ts';
import type { Theme, UiTheme } from '../src/theme.ts';
import { TokenColors, normalizeColor, workbenchColor } from '../src/tokens.ts';
import { VSCODE_COLORS } from '../src/vscode-colors.ts';
import { drawn } from './golden-control.ts';

interface ThemeFile { colors?: Record<string, unknown>; settings?: unknown[]; tokenColors?: unknown[]; semanticTokenColors?: Record<string, unknown> }

export interface Audited {
  theme: Theme;
  uiTheme: UiTheme;
  strict: boolean;
  registry?: ColorRegistry;
  audit: ThemeAudit;
  details: AuditDetails;
  /** Whether the theme was read from its files, which the details then name. */
  files: boolean;
}

/** How many times each kind of source was checked, to see that a test reaches them. */
export type Seen = Map<string, number>;

/** The same color, however it is written: '#12100c', '#12100C' and '#12100CFF'. */
const same = (a: string | undefined, b: string | undefined) => (a === undefined || b === undefined ? a === b : workbenchColor(a) === workbenchColor(b));

/** Checks every detail of an audit, and returns the kinds of sources met. */
export function verifyDetails(audited: Audited, seen: Seen = new Map()): Seen {
  const { theme, uiTheme, strict, audit, details, files } = audited;
  const registry = audited.registry ?? VSCODE_COLORS;
  const workbench = new WorkbenchColors(theme, uiTheme, registry);
  const editor = new WorkbenchColors(theme, uiTheme);
  const tokens = new TokenColors(theme, uiTheme);
  const contents = files ? theme.files.map((file) => parseJsonc(readFileSync(file, 'utf8')) as ThemeFile) : [];
  const verified = new Set<TracedColor>();
  const note = (kind: string) => { seen.set(kind, (seen.get(kind) ?? 0) + 1); };

  const key = (color: string | undefined, source: ColorSource & { kind: 'key' }) => {
    note(`key: ${source.origin}`);
    if (source.origin === 'unset') {
      assert.ok(strict && theme.colors[source.key] === undefined && color === undefined, `${source.key} is set`);
      return;
    }
    // The syntax reads the text color of the editor without the colors of the extension
    const found = [workbench, editor].map((colors) => colors.get(source.key)).find((c) => same(c.color, color));
    assert.ok(found, `${source.key}: ${String(color)} is not its color`);
    assert.equal(source.origin, found.origin, source.key);
    assert.deepEqual((source.reads ?? []).map((read) => (read.source.kind === 'key' ? read.source.key : '?')), found.from, `${source.key}: the keys that its default reads`);
    assert.equal(source.contributed === true, source.origin !== 'theme' && registry[source.key] !== VSCODE_COLORS[source.key], source.key);
    if (source.contributed) note('key: contributed');
    if (source.written !== undefined) note('key: replaced');
    assert.equal(source.file !== undefined, files && source.origin === 'theme', `${source.key}: its file`);
    if (source.file !== undefined) {
      if (source.file > 0) note('key: included file');
      const content = contents[source.file];
      // The old format (`settings`) gives workbench colors other names: only its file is checked
      if (content?.settings === undefined) {
        const written = content?.colors?.[source.key];
        assert.equal(written, source.written ?? theme.colors[source.key], `${source.key} in ${String(theme.files[source.file])}`);
        assert.equal(readColor(String(written), '', '', []), theme.colors[source.key]);
        for (const other of contents.slice(0, source.file)) assert.ok(other.colors?.[source.key] === undefined, `${source.key}: a file that includes it sets it again`);
      }
    }
  };

  const verify = (traced: TracedColor): void => {
    if (verified.has(traced)) return;
    verified.add(traced);
    const { color, source } = traced;
    switch (source.kind) {
      case 'key':
        key(color, source);
        source.reads?.forEach(verify);
        break;
      case 'token': {
        note(source.rule ? 'token' : 'token: no rule');
        if (!source.rule) {
          assert.equal(color, undefined);
          break;
        }
        const rule = theme.tokenColors[source.rule.index];
        const scopes = typeof rule?.scope === 'string' ? rule.scope.split(',') : Array.isArray(rule?.scope) ? rule.scope.map(String) : [];
        assert.ok(scopes.some((scope) => scope.trim() === source.rule?.selector), `${source.scope}: ${source.rule.selector} is not in ${JSON.stringify(rule?.scope)}`);
        assert.equal(normalizeColor(rule?.settings?.foreground), color, `${source.scope}: the color of its rule`);
        assert.equal(tokens.style(source.scope.split(' ')).foreground, color, source.scope);
        assert.equal(source.rule.name, typeof rule?.name === 'string' && rule.name !== '' ? rule.name : undefined);
        assert.equal(source.rule.file !== undefined, files);
        if (source.rule.file !== undefined) {
          const content = contents[source.rule.file];
          assert.ok([...(content?.tokenColors ?? []), ...(content?.settings ?? [])].some((r) => JSON.stringify((r as { scope?: unknown }).scope) === JSON.stringify(rule?.scope)), `${source.scope}: its file has no such rule`);
        }
        break;
      }
      case 'semantic': {
        note('semantic');
        const rule = theme.semanticTokenColors.findLast((r) => r.selector === source.selector);
        const style = rule?.style;
        const written = typeof style === 'string' ? style : (style as { foreground?: unknown } | undefined)?.foreground;
        const read = typeof written === 'string' ? readColor(written, '', '', []) : undefined;
        assert.ok(same(color, read), `${source.selector}: ${String(color)}, its rule gives ${String(read)}`);
        assert.equal(source.written, written === read ? undefined : written);
        if (files) assert.equal(theme.files[source.file ?? -1], rule?.file);
        break;
      }
      case 'fallback':
        note(`fallback: ${source.by}`);
        assert.equal(source.missing.color, undefined, 'a fallback replaces a color that is there');
        assert.ok(same(color, source.used.color), `${String(color)} replaced by ${String(source.used.color)}`);
        verify(source.missing);
        verify(source.used);
        break;
      case 'composed':
        note('composed');
        assert.ok(source.color.color !== undefined);
        assert.ok(source.on.color === undefined || parse(source.color.color).alpha < 1, 'an opaque color is not composed');
        assert.equal(color, source.on.color === undefined ? undefined : over(source.color.color, source.on.color));
        verify(source.color);
        verify(source.on);
        break;
      case 'dimmed':
        note(`dimmed: ${String(source.percent)}%`);
        assert.ok(!strict && source.color.color !== undefined && source.on.color !== undefined);
        assert.equal(color, drawn(source.color.color, source.on.color, source.percent));
        verify(source.color);
        verify(source.on);
        break;
      case 'terminal':
        note('terminal');
        assert.ok(!strict && source.color.color !== undefined && source.on.color !== undefined);
        assert.equal(color, terminalColor(source.color.color, source.on.color, source.minimum));
        assert.notEqual(color, source.color.color, 'a color that xterm.js keeps is not adjusted');
        assert.ok(contrast(source.color.color, source.on.color) < source.minimum);
        verify(source.color);
        verify(source.on);
        break;
    }
  };

  const measured = (colors: readonly TracedColor[], shown: readonly string[] | undefined): [string, string] => {
    colors.forEach(verify);
    assert.deepEqual(colors.map((c) => c.color?.toUpperCase()), shown);
    return colors.map((c) => c.color ?? '') as [string, string];
  };

  assert.equal(details.checks.length, audit.checks.length);
  for (const [i, check] of audit.checks.entries()) verifyCheck(check, details.checks[i], measured, verify);

  const pairs = (results: readonly (Pick<Distinction, 'colors' | 'deltaE2000' | 'cie76' | 'pair'> & Partial<Distinction>)[], found: AuditDetails['distinctions']) => {
    assert.equal(found.length, results.length);
    for (const [i, result] of results.entries()) {
      const detail = found[i];
      assert.ok(detail);
      const [a, b] = measured(detail.colors, result.colors);
      assert.equal(detail.metric, 'CIEDE2000');
      assert.equal(detail.minimum.value, 7);
      assert.equal(detail.minimum.criterion, undefined, 'the CIEDE2000 minimum is not one of WCAG');
      if (result.view !== undefined) {
        const simulation: Simulation | null | undefined = (VIEWS[result.view])[result.model ?? ''];
        assert.notEqual(simulation, undefined, `${result.view}: ${String(result.model)}`);
        assert.equal(deltaE2000(a, b, simulation ?? null), result.deltaE2000);
        assert.equal(deltaE(a, b, simulation ?? null), result.cie76);
      }
      // A transparent color is composed on one of the places where VS Code draws the pair
      for (const { source } of detail.colors) {
        if (source.kind === 'composed') assert.ok(detail.places.some((place) => JSON.stringify(source.on).includes(`"key":"${place}"`)), result.pair.join(' / '));
      }
    }
  };
  pairs(audit.distinctions, details.distinctions);
  pairs(audit.achromatopsia, details.achromatopsia);
  return seen;
}

function verifyCheck(check: Check, detail: CheckDetails | undefined, measured: (colors: readonly TracedColor[], shown: readonly string[] | undefined) => [string, string], verify: (color: TracedColor) => void): void {
  assert.ok(detail, check.label);
  verifyMinimum(detail.minimum);
  switch (detail.measure) {
    case 'contrast':
      assert.equal(detail.minimum.value, check.minimum, check.label);
      assert.equal(detail.minimum.policy === 'information', check.information === true, check.label);
      if (check.status === 'missing') {
        detail.colors.forEach(verify);
        assert.ok(detail.colors.some((c) => c.color === undefined), `${check.label}: no color is missing`);
      } else assert.equal(contrast(...measured(detail.colors, check.colors)), check.value, check.label);
      break;
    case 'difference':
      assert.equal(detail.minimum.value, check.minimum, check.label);
      assert.equal(deltaE(...measured(detail.colors, check.colors)), check.value, check.label);
      break;
    case 'style':
      assert.equal(detail.minimum.value, check.minimum, check.label);
      assert.equal(check.value, null);
      assert.equal(detail.minimum.policy, check.information === true ? 'information' : 'strict');
      break;
    case 'presence':
      assert.deepEqual([check.value, check.status, detail.minimum.value], [null, 'missing', null], check.label);
      assert.ok(check.label.endsWith(detail.key ?? detail.selector ?? '?'), check.label);
      break;
  }
}

/** A minimum that WCAG decides has the value of its criterion; a rule without a written reason refers to none. */
function verifyMinimum(minimum: Minimum): void {
  if (minimum.policy === 'wcag') assert.ok(minimum.criterion !== undefined && CRITERIA[minimum.criterion].value === minimum.value);
  if (minimum.undocumented) assert.equal(minimum.criterion, undefined);
  if (minimum.criterion !== undefined && typeof minimum.value === 'number') assert.equal(CRITERIA[minimum.criterion].value, minimum.value);
}
