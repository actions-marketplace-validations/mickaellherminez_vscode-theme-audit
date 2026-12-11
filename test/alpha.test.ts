// Transparent colors to tell apart are measured as they show: composed on the background where VS Code 1.147.0 draws
// them, before the color blindness simulation and the color difference. Opaque colors are measured as before.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { MIN_DELTA_E_2000, auditTheme } from '../src/audit.ts';
import type { Distinction, ThemeAudit } from '../src/audit.ts';
import { over } from '../src/color.ts';
import { deltaE2000 } from '../src/difference.ts';
import { textReport } from '../src/report.ts';
import type { Report } from '../src/report.ts';
import { ACHROMATOPSIA, VIEWS } from '../src/simulation.ts';
import type { TextMateRule, Theme } from '../src/theme.ts';

/** A theme whose rules color every syntax context of their category. A Python variable has no scope of its own. */
function theme(colors: Record<string, string>, tokens: Record<string, string> = {}): Theme {
  const scopes: Record<string, string> = { variable: 'variable, source.python' };
  const tokenColors: TextMateRule[] = Object.entries(tokens).map(([scope, foreground]) => ({ scope: scopes[scope] ?? scope, settings: { foreground } }));
  return { files: [], colors, tokenColors, semanticHighlighting: false, warnings: [], semanticTokenColors: [] };
}

const DARK = { 'editor.background': '#1E1E2E', 'editor.foreground': '#CDD6F4' };
const LIGHT = { 'editor.background': '#FDF6E3', 'editor.foreground': '#586E75' };

function pairIn(audit: ThemeAudit, a: string, b: string, view: Distinction['view'] = 'normal'): Distinction {
  const found = audit.distinctions.find((d) => d.view === view && d.pair.join() === `${a},${b}`);
  assert.ok(found, `no ${view} result for ${a} / ${b}`);
  return found;
}

/** The smallest difference among the models of a vision, as the audit measures it. */
function expected(view: Distinction['view'], a: string, b: string): number {
  return Math.min(...Object.values(VIEWS[view]).map((simulation) => deltaE2000(a, b, simulation)));
}

describe('opaque colors are measured as before', () => {
  test('two opaque colors keep their colors and their difference', () => {
    const audit = auditTheme(theme(DARK, { comment: '#7F849C', variable: '#F38BA8' }), 'vs-dark');
    for (const view of ['normal', 'protan', 'deutan', 'tritan'] as const) {
      const result = pairIn(audit, 'comment', 'variable', view);
      assert.deepEqual(result.colors, ['#7F849C', '#F38BA8']);
      assert.equal(result.deltaE2000, expected(view, '#7F849C', '#F38BA8'));
    }
  });

  test('a color with the highest opacity is opaque', () => {
    const opaque = auditTheme(theme(DARK, { comment: '#7F849C', variable: '#F38BA8' }), 'vs-dark');
    const full = auditTheme(theme(DARK, { comment: '#7F849CFF', variable: '#F38BA8' }), 'vs-dark');
    assert.equal(pairIn(full, 'comment', 'variable').deltaE2000, pairIn(opaque, 'comment', 'variable').deltaE2000);
  });
});

describe('a transparent color is composed on the editor before it is simulated and measured', () => {
  test('one transparent color, on a dark and on a light background', () => {
    for (const colors of [DARK, LIGHT]) {
      const audit = auditTheme(theme(colors, { comment: '#8FA2A0B3', variable: '#E74492' }), colors === DARK ? 'vs-dark' : 'vs');
      const shown = over('#8FA2A0B3', colors['editor.background']);
      for (const view of ['normal', 'protan', 'deutan', 'tritan'] as const) {
        const result = pairIn(audit, 'comment', 'variable', view);
        assert.deepEqual(result.colors, [shown, '#E74492']);
        assert.equal(result.deltaE2000, expected(view, shown, '#E74492'));
        assert.equal(result.status, result.deltaE2000 >= MIN_DELTA_E_2000 ? 'pass' : 'fail');
      }
    }
  });

  test('the same transparent color differs on different backgrounds', () => {
    const tokens = { comment: '#8FA2A0B3', variable: '#E74492' };
    const dark = pairIn(auditTheme(theme(DARK, tokens), 'vs-dark'), 'comment', 'variable');
    const light = pairIn(auditTheme(theme(LIGHT, tokens), 'vs'), 'comment', 'variable');
    assert.notDeepEqual(dark.colors, light.colors);
    assert.notEqual(dark.deltaE2000, light.deltaE2000);
  });

  test('two transparent colors, and the same color with two opacities', () => {
    const audit = auditTheme(theme(DARK, { comment: '#8FA2A0B3', variable: '#8FA2A040' }), 'vs-dark');
    const [a, b] = [over('#8FA2A0B3', DARK['editor.background']), over('#8FA2A040', DARK['editor.background'])];
    const result = pairIn(audit, 'comment', 'variable');
    assert.deepEqual(result.colors, [a, b]);
    assert.ok(result.deltaE2000 > 0, 'the same color with another opacity shows differently');
    assert.equal(result.deltaE2000, expected('normal', a, b));
  });

  test('two colors with no opacity both show the background, and are confused in every vision', () => {
    const audit = auditTheme(theme(DARK, { comment: '#FF000000', variable: '#00FF0000' }), 'vs-dark');
    for (const view of ['normal', 'protan', 'deutan', 'tritan'] as const) {
      const result = pairIn(audit, 'comment', 'variable', view);
      assert.deepEqual(result.colors, [DARK['editor.background'], DARK['editor.background']]);
      assert.equal(result.deltaE2000, 0);
      assert.equal(result.status, 'fail');
    }
  });

  test('a status can change in both directions, and only through the composition', () => {
    // Without composition, the alpha would be ignored: these values show what the audit measured before
    const [comment, keyword] = ['#68919CB3', '#009999'];
    const confusedBefore = auditTheme(theme(LIGHT, { comment, 'entity.name.type': keyword }), 'vs');
    const result = pairIn(confusedBefore, 'class', 'comment', 'deutan');
    assert.ok(expected('deutan', keyword, comment) < MIN_DELTA_E_2000, 'raw colors are confused');
    assert.equal(result.deltaE2000, expected('deutan', keyword, over(comment, LIGHT['editor.background'])));
    assert.equal(result.status, 'pass');

    const [faded, accent] = ['#8A8A8AB3', '#00B8A9'];
    const distinctBefore = auditTheme(theme(LIGHT, { comment: faded, 'entity.name.type': accent }), 'vs');
    const protan = pairIn(distinctBefore, 'class', 'comment', 'protan');
    assert.ok(expected('protan', accent, faded) >= MIN_DELTA_E_2000, 'raw colors are distinct');
    assert.equal(protan.status, 'fail');
  });

  test('achromatopsia measures the syntax colors as they show too', () => {
    const audit = auditTheme(theme(DARK, { comment: '#8FA2A0B3', variable: '#E74492' }), 'vs-dark');
    const gray = audit.achromatopsia.find((p) => p.pair.join() === 'comment,variable');
    const shown = over('#8FA2A0B3', DARK['editor.background']);
    assert.ok(gray);
    assert.deepEqual(gray.colors, [shown, '#E74492']);
    assert.equal(gray.deltaE2000, deltaE2000(shown, '#E74492', ACHROMATOPSIA));
  });
});

describe('each color shows on the background where VS Code 1.147.0 draws it', () => {
  test('alerts on the editor, changes on its gutter', () => {
    const audit = auditTheme(theme({
      ...DARK, 'editorGutter.background': '#101018',
      'editorError.foreground': '#F1474780', 'editorWarning.foreground': '#CCA70080',
      'editorGutter.addedBackground': '#2EA04380', 'editorGutter.modifiedBackground': '#0078D480',
    }), 'vs-dark');
    assert.deepEqual(pairIn(audit, 'error', 'warning').colors, [over('#F1474780', '#1E1E2E'), over('#CCA70080', '#1E1E2E')]);
    assert.deepEqual(pairIn(audit, 'added', 'modified').colors, [over('#2EA04380', '#101018'), over('#0078D480', '#101018')]);
  });

  test('a transparent gutter background is first composed on the editor background', () => {
    const audit = auditTheme(theme({ ...DARK, 'editorGutter.background': '#FFFFFF20', 'editorGutter.addedBackground': '#2EA04380' }), 'vs-dark');
    const gutter = over('#FFFFFF20', '#1E1E2E');
    assert.equal(pairIn(audit, 'added', 'modified').colors[0], over('#2EA04380', gutter));
  });

  test('without a gutter color, the gutter shows the editor background, as its VS Code default', () => {
    const audit = auditTheme(theme({ ...DARK, 'editorGutter.addedBackground': '#2EA04380' }), 'vs-dark');
    assert.equal(pairIn(audit, 'added', 'modified').colors[0], over('#2EA04380', '#1E1E2E'));
  });

  test('test results in the side bar, the panel and the gutter: the closest place counts', () => {
    const colors = {
      ...DARK, 'sideBar.background': '#FFFFFF', 'panel.background': '#000000', 'editorGutter.background': '#808080',
      'testing.iconPassed': '#73C99180', 'testing.iconFailed': '#F1474780',
    };
    const audit = auditTheme(theme(colors), 'vs-dark');
    const places = ['#FFFFFF', '#000000', '#808080'].map((back) => [over('#73C99180', back), over('#F1474780', back)] as const);
    for (const view of ['normal', 'protan', 'deutan', 'tritan'] as const) {
      const result = pairIn(audit, 'test passed', 'test failed', view);
      const deltas = places.map(([a, b]) => expected(view, a, b));
      assert.equal(result.deltaE2000, Math.min(...deltas));
      assert.deepEqual(result.colors, [...(places[deltas.indexOf(Math.min(...deltas))] ?? [])]);
    }
  });

  test('Git graph lines on the side bar', () => {
    const audit = auditTheme(theme({ ...DARK, 'sideBar.background': '#252526', 'scmGraph.foreground1': '#FFB00080' }), 'vs-dark');
    assert.equal(pairIn(audit, 'Git graph 1', 'Git graph 2').colors[0], over('#FFB00080', '#252526'));
  });

  test('in strict mode too, with the defaults of VS Code for a background that the theme does not set', () => {
    const audit = auditTheme(theme({ ...DARK, 'editorGutter.addedBackground': '#2EA04380', 'editorGutter.modifiedBackground': '#0078D4' }), 'vs-dark', { strict: true });
    assert.deepEqual(pairIn(audit, 'added', 'modified').colors, [over('#2EA04380', '#1E1E2E'), '#0078D4']);
  });
});

test('the reports give the colors that were measured, and each difference can be measured again from them', () => {
  const audit = auditTheme(theme({ ...DARK, 'editorGutter.addedBackground': '#2EA04380' }, { comment: '#8FA2A0B3', variable: '#8FA2A0B3' }), 'vs-dark');
  for (const result of audit.distinctions) {
    const simulation = VIEWS[result.view][result.model ?? ''];
    assert.notEqual(simulation, undefined);
    assert.equal(deltaE2000(result.colors[0], result.colors[1], simulation ?? null), result.deltaE2000);
    for (const color of result.colors) assert.match(color, /^#[0-9A-F]{6}$|^#[0-9A-F]{6}FF$/, 'a measured color is opaque');
  }
  const report: Report = {
    format: 1, tool: { name: 'vscode-theme-audit', version: 'test' }, vscode: { version: '1.147.0', commit: '0'.repeat(40) },
    strict: false, minimumDeltaE2000: 7, warnings: [], variety: [], summary: { themes: 1, themesWithFailures: 1, failures: 1, unreadable: 0 },
    themes: [{ label: 'Alpha', file: 'alpha.json', uiTheme: 'vs-dark', warnings: [], summary: { checks: 0, failed: 0, missing: 0, information: 0, pairs: 0, confused: 0, ignored: 0 }, ...audit }],
  };
  const shown = over('#8FA2A0B3', DARK['editor.background']);
  assert.ok(textReport(report).includes(`CONFUSED comment / variable (${shown} / ${shown}): ΔE2000 under 7`));
});
