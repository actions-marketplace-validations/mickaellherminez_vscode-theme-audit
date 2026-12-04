// The checks on cases that the themes of 365 Day & Night do not show: failures, missing colors, the colors that
// VS Code shows for any theme, and the variety between themes.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { auditTheme, auditVariety, hueFamily, isFailure, terminalColor, tokenColors, varietyFailures } from '../src/audit.ts';
import type { Check, ThemeAudit } from '../src/audit.ts';
import { contrast, over } from '../src/color.ts';
import type { TextMateRule, Theme, UiTheme } from '../src/theme.ts';

function theme(colors: Record<string, string> = {}, tokenColors: TextMateRule[] = [], semantic: Record<string, unknown> = {}, semanticHighlighting = false): Theme {
  return {
    files: [], colors, tokenColors, semanticHighlighting, warnings: [],
    semanticTokenColors: Object.entries(semantic).map(([selector, style]) => ({ selector, style, file: '' })),
  };
}

function check(audit: ThemeAudit, label: string): Check {
  const found = audit.checks.find((c) => c.label === label);
  assert.ok(found, `no check "${label}"`);
  return found;
}

const DARK = { 'editor.background': '#1E1E2E', 'editor.foreground': '#CDD6F4' };

describe('the colors that the checks read', () => {
  test('by default, those that VS Code shows, its defaults included', () => {
    const audit = auditTheme(theme(), 'vs-dark');
    const text = check(audit, 'Editor: text / background');
    assert.equal(text.value, contrast('#BBBBBB', '#1E1E1E'));
    assert.equal(text.status, 'pass');
  });

  test('in strict mode, only those that the theme sets', () => {
    assert.deepEqual(auditTheme(theme(), 'vs-dark', { strict: true }).checks, [{ label: 'editor.background', value: null, minimum: 0, status: 'missing' }]);
    const audit = auditTheme(theme({ 'editor.background': '#1E1E2E' }), 'vs-dark', { strict: true });
    assert.equal(check(audit, 'Editor: text / background').status, 'missing');
  });

  test('a color that the audit cannot resolve is missing: information by default, a failure in strict mode', () => {
    const missing = check(auditTheme(theme(DARK), 'vs-dark'), 'Find: border of the current match');
    assert.deepEqual(missing, { label: 'Find: border of the current match', value: null, minimum: 3, status: 'missing' });
    assert.equal(isFailure(missing), false);
    assert.equal(isFailure(missing, true), true);
  });

  test('the terminal takes the background of the panel when it has none, as in VS Code', () => {
    const audit = auditTheme(theme({ ...DARK, 'panel.background': '#11111B' }), 'vs-dark');
    assert.equal(check(audit, 'Terminal: text / background').value, contrast('#CCCCCC', '#11111B'));
  });

  test('a transparent color is composed on its background', () => {
    const audit = auditTheme(theme({ ...DARK, 'editor.selectionBackground': '#CDD6F440' }), 'vs-dark');
    const selection = over('#CDD6F440', '#1E1E2E');
    assert.equal(check(audit, 'Editor: selection visible on the background').value, contrast(selection, '#1E1E2E'));
    assert.equal(check(audit, 'Editor: selected text').value, contrast('#CDD6F4', selection));
  });
});

describe('contrast', () => {
  test('the main text needs 4.5:1 (WCAG AA), 7:1 in high contrast and in strict mode', () => {
    const minimum = (uiTheme: UiTheme, strict = false) => check(auditTheme(theme(DARK), uiTheme, { strict }), 'Editor: text / background').minimum;
    assert.deepEqual([minimum('vs-dark'), minimum('vs'), minimum('hc-black'), minimum('hc-light'), minimum('vs-dark', true)], [4.5, 4.5, 7, 7, 7]);
    assert.equal(check(auditTheme(theme(DARK), 'vs-dark'), 'sideBar.foreground / sideBar.background').minimum, 4.5);
  });

  test('a pair under its minimum fails', () => {
    const audit = auditTheme(theme({ ...DARK, 'editorLineNumber.foreground': '#45475A' }), 'vs-dark');
    const numbers = check(audit, 'Line numbers');
    assert.equal(numbers.status, 'fail');
    assert.equal(numbers.minimum, 4.5);
    assert.equal(isFailure(numbers), true);
  });

  test('in high contrast, text needs 7:1, except the selected text of the debug console', () => {
    const audit = auditTheme(theme({ 'editor.background': '#000000', 'editor.foreground': '#FFFFFF' }), 'hc-black');
    assert.equal(check(audit, 'Line numbers').minimum, 7);
    assert.equal(check(audit, 'Debug console: infoForeground selected').minimum, 4.5);
  });
});

describe('the terminal', () => {
  test('VS Code changes the color of the text until it reaches 4.5:1, as xterm.js does', () => {
    // Expected colors computed by rgba.ensureContrastRatio of xterm.js 6.1.0-beta.337 itself
    const cases = [
      ['#0451A5', '#FFFFFF', '#0451A5'], ['#2472C8', '#1E1E1E', '#4E8ED3'], ['#666666', '#1E1E1E', '#919191'],
      ['#000000', '#1E1E1E', '#878787'], ['#E5E510', '#FFFFFF', '#787807'], ['#808080', '#7F7F7F', '#161616'],
      ['#CCCCCC', '#11111B', '#CCCCCC'], ['#BC3FBC', '#252526', '#C965C9'],
    ];
    for (const [foreground, background, shown] of cases) assert.equal(terminalColor(foreground ?? '', background ?? ''), shown, `${String(foreground)} on ${String(background)}`);
  });

  test('the checks measure the color shown, except in strict mode', () => {
    const colors = { ...DARK, 'terminal.background': '#1E1E1E', 'terminal.ansiBlue': '#2472C8' };
    const shown = check(auditTheme(theme(colors), 'vs-dark'), 'Terminal ANSI Blue');
    assert.equal(shown.value, contrast('#4E8ED3', '#1E1E1E'));
    assert.equal(shown.status, 'pass');
    const strict = check(auditTheme(theme(colors), 'vs-dark', { strict: true }), 'Terminal ANSI Blue');
    assert.equal(strict.value, contrast('#2472C8', '#1E1E1E'));
    assert.equal(strict.status, 'fail');
  });

  test('in high contrast, 4.5:1 is not enough for the text', () => {
    const colors = { 'editor.background': '#000000', 'editor.foreground': '#FFFFFF', 'terminal.background': '#000000', 'terminal.ansiBlue': '#0000EE' };
    const blue = check(auditTheme(theme(colors), 'hc-black'), 'Terminal ANSI Blue');
    assert.equal(blue.minimum, 7);
    assert.equal(blue.status, 'fail');
    assert.ok(blue.value !== null && blue.value >= 4.5);
  });
});

// Each measure on a theme where the two modes differ: general mode follows VS Code 1.147.0, where the element is and in
// the color that it has there; strict mode keeps the colors, the backgrounds and the minimums of audit.py
describe('where VS Code shows a color, in general mode only', () => {
  /** What a check gives: its two colors as they show, its minimum and its status. */
  const result = (audit: ThemeAudit, label: string) => {
    const { colors, minimum, status } = check(audit, label);
    return [colors?.join(' on '), minimum, status];
  };
  const modes = (colors: Record<string, string>, uiTheme: UiTheme = 'vs-dark') => (
    { general: auditTheme(theme(colors), uiTheme), strict: auditTheme(theme(colors), uiTheme, { strict: true }) }
  );

  test('the Git color of a selected file: on the selection of a list without the focus', () => {
    const git = { modified: '#D9B26A', added: '#79C08A', deleted: '#E07A74', untracked: '#69C7A8', conflicting: '#D79BE6' };
    const { general, strict } = modes({
      ...DARK, 'sideBar.background': '#161B27', 'list.activeSelectionBackground': '#7A5AE0', 'list.inactiveSelectionBackground': '#2A3147',
      ...Object.fromEntries(Object.entries(git).map(([state, color]) => [`gitDecoration.${state}ResourceForeground`, color])),
    });
    for (const [state, color] of Object.entries(git)) {
      const [inactive, active] = ['inactive', 'active'].map((list) => `gitDecoration.${state}ResourceForeground / list.${list}SelectionBackground`) as [string, string];
      assert.deepEqual(result(general, inactive), [`${color} on #2A3147`, 3, 'pass']);
      assert.deepEqual(result(strict, active), [`${color} on #7A5AE0`, 3, 'fail']);
      // One check for each state, in both modes
      assert.deepEqual([general, strict].map(({ checks }) => checks.filter(({ label }) => label === inactive || label === active).length), [1, 1]);
    }
  });

  test('the text found: the color of the theme for the matches, when it gives one', () => {
    const found = { ...DARK, 'editor.findMatchBackground': '#F2C94C', 'editor.findMatchHighlightBackground': '#4A5F2E' };
    const [current, others] = ['Find: text / current match', 'Find: text / other matches'] as const;
    const { general, strict } = modes({ ...found, 'editor.findMatchForeground': '#1A1A1A', 'editor.findMatchHighlightForeground': '#A3AD6B' });
    assert.deepEqual([result(general, current), result(general, others)], [['#1A1A1A on #F2C94C', 4.5, 'pass'], ['#A3AD6B on #4A5F2E', 4.5, 'fail']]);
    const written = [['#CDD6F4 on #F2C94C', 4.5, 'fail'], ['#CDD6F4 on #4A5F2E', 4.5, 'pass']];
    assert.deepEqual([result(strict, current), result(strict, others)], written);
    // Without them, the text keeps its syntax color: the text color of the editor is measured, in both modes
    for (const audit of Object.values(modes(found))) assert.deepEqual([result(audit, current), result(audit, others)], written);
    // Each key is about its own matches
    assert.deepEqual(result(modes({ ...found, 'editor.findMatchForeground': '#1A1A1A' }).general, others), written[1]);
    assert.deepEqual(result(modes({ ...found, 'editor.findMatchHighlightForeground': '#A3AD6B' }).general, current), written[0]);
  });

  test('the selected text of the terminal: corrected on the selection, as the other text of the terminal', () => {
    // The color that VS Code shows for this text on this selection, read on the screen
    const selected = { 'terminal.background': '#0E1119', 'terminal.selectionBackground': '#65116E', 'terminal.selectionForeground': '#6524E9' };
    const label = 'Terminal: selected text';
    const { general, strict } = modes({ ...DARK, ...selected });
    assert.deepEqual(result(general, label), ['#B798F7 on #65116E', 4.5, 'pass']);
    assert.deepEqual(result(strict, label), ['#6524E9 on #65116E', 4.5, 'fail']);
    // In high contrast, the terminal still corrects to 4.5, and the text needs 7
    const high = modes({ 'editor.background': '#000000', 'editor.foreground': '#FFFFFF', ...selected }, 'hc-black');
    assert.deepEqual(result(high.general, label), ['#B798F7 on #65116E', 7, 'fail']);
    assert.deepEqual(result(high.strict, label), ['#6524E9 on #65116E', 7, 'fail']);
    // Without a color of its own, the text has the one of the terminal, corrected on the selection, not on the terminal
    const plain = modes({ ...DARK, 'terminal.background': '#0E1119', 'terminal.foreground': '#6524E9', 'terminal.selectionBackground': '#65116E' }).general;
    assert.deepEqual(result(plain, label), ['#B798F7 on #65116E', 4.5, 'pass']);
    assert.deepEqual(result(plain, 'Terminal: text / background'), [`${terminalColor('#6524E9', '#0E1119')} on #0E1119`, 4.5, 'pass']);
    // A text that has the contrast of the terminal keeps its color
    assert.deepEqual(result(modes({ ...DARK, ...selected, 'terminal.selectionForeground': '#FFFFFF' }).general, label), ['#FFFFFF on #65116E', 4.5, 'pass']);
  });

  test('the debug console: in the panel, with the text color of the interface', () => {
    const texts = { infoForeground: '#4B6FD0', warningForeground: '#B58A2A', errorForeground: '#D96A63', sourceForeground: '#8F98AB' };
    const colors = {
      ...DARK, 'terminal.background': '#0E1119', 'terminal.foreground': '#DDE2EE', 'panel.background': '#E4E7EF', 'foreground': '#8791A6', 'selection.background': '#6C7BC466',
      ...Object.fromEntries(Object.entries(texts).map(([name, color]) => [`debugConsole.${name}`, color])),
    };
    const { general, strict } = modes(colors);
    // selection.background over each background, at 40%
    const [onPanel, onTerminal] = ['#B4BCDE', '#343B5D'];
    assert.deepEqual(result(general, 'Debug console: selection visible'), [`${onPanel} on #E4E7EF`, 1.35, 'pass']);
    assert.deepEqual(result(strict, 'Debug console: selection visible'), [`${onTerminal} on #0E1119`, 1.35, 'pass']);
    assert.deepEqual(result(general, 'Debug console: foreground'), ['#8791A6 on #E4E7EF', 4.5, 'fail']);
    assert.deepEqual(result(general, 'Debug console: foreground selected'), [`#8791A6 on ${onPanel}`, 4.5, 'fail']);
    assert.deepEqual(result(strict, 'Debug console: foreground'), ['#DDE2EE on #0E1119', 4.5, 'pass']);
    assert.deepEqual(result(strict, 'Debug console: foreground selected'), [`#DDE2EE on ${onTerminal}`, 4.5, 'pass']);
    for (const [name, color] of Object.entries(texts)) {
      const first = (audit: ThemeAudit, label: string) => result(audit, label)[0];
      assert.deepEqual([first(general, `Debug console: ${name}`), first(general, `Debug console: ${name} selected`)], [`${color} on #E4E7EF`, `${color} on ${onPanel}`]);
      assert.deepEqual([first(strict, `Debug console: ${name}`), first(strict, `Debug console: ${name} selected`)], [`${color} on #0E1119`, `${color} on ${onTerminal}`]);
    }
    // The text color of the terminal has no effect on it
    assert.deepEqual(result(modes({ ...colors, 'terminal.foreground': '#FF0000' }).general, 'Debug console: foreground'), ['#8791A6 on #E4E7EF', 4.5, 'fail']);
  });

  test('the gutter: the line numbers, the changes and the icon that runs a test', () => {
    const items: [string, string, string][] = [
      ['Line numbers', 'editorLineNumber.foreground', '#8E99B3'], ['Active line number', 'editorLineNumber.activeForeground', '#A9B4CC'],
      ['Indicator editorGutter.addedBackground', 'editorGutter.addedBackground', '#4F9A66'],
      ['Indicator editorGutter.modifiedBackground', 'editorGutter.modifiedBackground', '#3E93B8'],
      ['Indicator editorGutter.deletedBackground', 'editorGutter.deletedBackground', '#D0605E'],
      ['Testing: testing.runAction / editor', 'testing.runAction', '#63B27A'],
    ];
    const colors = { ...DARK, ...Object.fromEntries(items.map(([, key, color]) => [key, color])), 'editorError.foreground': '#F38BA8' };
    const { general, strict } = modes({ ...colors, 'editorGutter.background': '#566179' });
    for (const [label, , color] of items) {
      const minimum = label.includes('ine number') ? 4.5 : 3;
      assert.deepEqual(result(general, label), [`${color} on #566179`, minimum, 'fail']);
      assert.deepEqual(result(strict, label), [`${color} on #1E1E2E`, minimum, 'pass']);
      // By default, the gutter has the background of the editor
      assert.deepEqual(result(modes(colors).general, label), [`${color} on #1E1E2E`, minimum, 'pass']);
    }
    // The squiggles and the cursor are in the text
    assert.deepEqual(result(general, 'Indicator editorError.foreground'), ['#F38BA8 on #1E1E2E', 3, 'pass']);
    assert.equal(check(general, 'Cursor').colors?.[1], '#1E1E2E');
  });

  test('the Activity Bar: its icons need 3:1 in every theme type, and the text of its badge keeps its minimum', () => {
    const bar = (background: string, active: string, inactive: string) => ({
      'activityBar.background': background, 'activityBar.foreground': active, 'activityBar.inactiveForeground': inactive,
      'activityBarBadge.background': background, 'activityBarBadge.foreground': inactive,
    });
    const labels = ['activityBar.foreground / activityBar.background', 'activityBar.inactiveForeground / activityBar.background', 'activityBarBadge.foreground / activityBarBadge.background'] as const;
    const dark = modes({ ...DARK, ...bar('#2B3346', '#8A93A8', '#7C859B') });
    const results = (audit: ThemeAudit) => labels.map((label) => result(audit, label).slice(1));
    assert.deepEqual(results(dark.general), [[3, 'pass'], [3, 'pass'], [4.5, 'fail']]);
    assert.deepEqual(results(dark.strict), [[4.5, 'fail'], [4.5, 'fail'], [4.5, 'fail']]);
    const high = modes({ 'editor.background': '#000000', 'editor.foreground': '#FFFFFF', ...bar('#000000', '#8C8C8C', '#595959') }, 'hc-black');
    assert.deepEqual(results(high.general), [[3, 'pass'], [3, 'fail'], [7, 'fail']]);
    assert.deepEqual(results(high.strict), [[7, 'fail'], [7, 'fail'], [7, 'fail']]);
  });

  test('a transparent side bar, panel or terminal: on the editor, before the selection that is on it', () => {
    const colors = {
      'editor.background': '#FAF9F5', 'editor.foreground': '#2B2B33',
      'sideBar.background': '#00000000', 'list.activeSelectionBackground': '#3F6FD633', 'list.activeSelectionForeground': '#1B2440',
      'list.inactiveSelectionBackground': '#3F6FD61F', 'list.inactiveSelectionForeground': '#1B2440', 'gitDecoration.addedResourceForeground': '#2F6B1E',
      'list.hoverBackground': '#3F6FD614', 'list.hoverForeground': '#1B2440',
      'terminal.background': '#1B244014', 'terminal.foreground': '#2B2B33', 'terminal.selectionBackground': '#3F6FD64D', 'terminal.inactiveSelectionBackground': '#3F6FD633',
      'panel.background': '#1B24400F', 'selection.background': '#3F6FD64D', 'debugConsole.errorForeground': '#A3211C', 'foreground': '#3A3A44',
      'editorGutter.background': '#1B24400A', 'editorLineNumber.foreground': '#5A5A66',
    };
    const { general, strict } = modes(colors, 'vs');
    // The side bar is fully transparent: the selections are on the editor, and on black for strict mode
    const expected: [string, string, string][] = [
      ['list.activeSelectionForeground / list.activeSelectionBackground', '#1B2440 on #D5DDEF', '#1B2440 on #0D162B'],
      ['list.inactiveSelectionForeground / list.inactiveSelectionBackground', '#1B2440 on #E3E8F1', '#1B2440 on #080D1A'],
      ['list.hoverForeground / list.hoverBackground', '#1B2440 on #EBEEF3', '#1B2440 on #050911'],
      // The terminal is #E9E8E7 over the editor, and its selections are on it
      ['Terminal: selected text', '#2B2B33 on #B6C3E2', '#2B2B33 on #263B6D'],
      ['Terminal: selection visible', '#B6C3E2 on #E9E8E7', '#263B6D on #E9E8E7'],
      ['Terminal: inactive selection visible', '#C7D0E4 on #E9E8E7', '#22335E on #E9E8E7'],
      // The panel is #EDECEA
      ['Debug console: selection visible', '#B8C6E4 on #EDECEA', '#263B6D on #E9E8E7'],
      ['Debug console: errorForeground', '#A3211C on #EDECEA', '#A3211C on #E9E8E7'],
      ['Debug console: errorForeground selected', '#A3211C on #B8C6E4', '#A3211C on #263B6D'],
      ['Line numbers', '#5A5A66 on #F1F1EE', '#5A5A66 on #FAF9F5'],
    ];
    for (const [label, now, before] of expected) assert.deepEqual([result(general, label)[0], result(strict, label)[0]], [now, before], label);
    assert.deepEqual(result(general, 'gitDecoration.addedResourceForeground / list.inactiveSelectionBackground'), ['#2F6B1E on #E3E8F1', 3, 'pass']);
    // What was composed on the editor already stays the same in both modes
    for (const audit of [general, strict]) assert.equal(result(audit, 'Terminal: text / background')[0], '#2B2B33 on #E9E8E7');
  });
});

describe('syntax colors', () => {
  const rules: TextMateRule[] = [
    { scope: 'keyword', settings: { foreground: '#CBA6F7' } },
    { scope: 'entity.name.function', settings: { foreground: '#CBA6F7' } },
    { scope: 'comment', settings: { foreground: '#7F849C', fontStyle: 'italic' } },
  ];

  test('in strict mode, a category that no rule colors has no color, except variables', () => {
    const strict = tokenColors(theme(DARK, rules), 'vs-dark', true);
    // A rule for `keyword` also colors `keyword.operator`, as in VS Code
    assert.deepEqual([...strict.keys()], ['comment', 'keyword', 'function', 'operator', 'variable']);
    assert.equal(strict.get('variable'), '#CDD6F4');
    // By default, the color that VS Code shows: the editor color for a category without a rule
    assert.equal(tokenColors(theme(DARK, rules), 'vs-dark').get('string'), '#CDD6F4');
  });

  test('two categories with the same color are confused in every vision', () => {
    const audit = auditTheme(theme(DARK, rules), 'vs-dark');
    const confused = audit.distinctions.filter((d) => d.pair.includes('keyword') && d.pair.includes('function'));
    assert.deepEqual(confused.map((d) => [d.view, d.deltaE2000, d.status]), [
      ['normal', 0, 'fail'], ['protan', 0, 'fail'], ['deutan', 0, 'fail'], ['tritan', 0, 'fail'],
    ]);
    assert.equal(confused[1]?.model, 'Machado 2009');
  });

  test('WCAG 1.4.1: the styles that carry a meaning, information by default and required in strict mode', () => {
    const audit = auditTheme(theme(DARK, rules), 'vs-dark');
    assert.equal(check(audit, 'Style (WCAG 1.4.1): comment in italic').status, 'pass');
    const link = check(audit, 'Style (WCAG 1.4.1): link underlined');
    assert.deepEqual(link, { label: 'Style (WCAG 1.4.1): link underlined', value: null, minimum: 'underline', status: 'fail', information: true });
    assert.equal(isFailure(link), false);
    const strict = check(auditTheme(theme(DARK, rules), 'vs-dark', { strict: true }), 'Style (WCAG 1.4.1): link underlined');
    assert.deepEqual(strict, { label: 'Style (WCAG 1.4.1): link underlined', value: null, minimum: 'underline', status: 'fail' });
    assert.equal(isFailure(strict, true), true);
  });

  test('achromatopsia is measured for information', () => {
    const audit = auditTheme(theme(DARK, rules), 'vs-dark');
    assert.ok(audit.achromatopsia.length > 0);
    assert.ok(audit.achromatopsia.every((p) => !('status' in p)));
  });
});

describe('semantic tokens', () => {
  const semantic = { 'variable.readonly': '#FAB387', '*.deprecated': { strikethrough: true } };

  test('checked when the theme enables them', () => {
    const off = auditTheme(theme(DARK, [], semantic), 'vs-dark');
    assert.equal(off.checks.some((c) => c.label.startsWith('Semantic: ') || c.label.includes('semantic')), false);
    const on = auditTheme(theme(DARK, [], semantic, true), 'vs-dark');
    assert.equal(check(on, 'Semantic: variable.readonly').status, 'pass');
    assert.equal(check(on, 'Style (WCAG 1.4.1): deprecated semantic token struck through').status, 'pass');
  });

  test('in strict mode, the semantic roles of 365 Day & Night are required', () => {
    const audit = auditTheme(theme(DARK, [], semantic), 'vs-dark', { strict: true });
    assert.equal(check(audit, 'Semantic: variable.readonly').status, 'pass');
    assert.equal(check(audit, 'Semantic: parameter').status, 'missing');
  });
});

describe('the rules of 365 Day & Night, in strict mode only', () => {
  test('required keys and the status bar button', () => {
    const colors = { ...DARK, 'statusBar.background': '#181825', 'statusBar.foreground': '#CDD6F4', '365DayNight.statusBarButton': '#F9E2AF' };
    const strict = auditTheme(theme(colors), 'vs-dark', { strict: true });
    assert.equal(check(strict, 'Required key: chat.slashCommandBackground').status, 'missing');
    assert.equal(check(strict, 'Status bar button / status bar').status, 'pass');
    assert.equal(check(strict, 'Status bar button distinct from the status bar text').status, 'pass');
    const general = auditTheme(theme(colors), 'vs-dark');
    assert.equal(general.checks.some((c) => c.label.startsWith('Required key') || c.label.startsWith('Status bar button')), false);
  });
});

describe('variety between the themes of an extension', () => {
  const named = (name: string, uiTheme: UiTheme, colors: Record<string, string>) => ({ name, uiTheme, theme: theme(colors, [
    { scope: 'keyword', settings: { foreground: '#CBA6F7' } }, { scope: 'entity.name.function', settings: { foreground: '#89B4FA' } },
    { scope: 'string', settings: { foreground: '#A6E3A1' } }, { scope: 'constant.numeric', settings: { foreground: '#FAB387' } },
    { scope: 'entity.name.class', settings: { foreground: '#F9E2AF' } }, { scope: 'comment', settings: { foreground: '#7F849C' } },
  ]) });
  const surfaces = (background: string) => ({ 'editor.background': background, 'sideBar.background': background, 'statusBar.background': background, 'activityBarBadge.background': background });

  test('themes that look the same fail, and at most 3 themes may share a hue family', () => {
    const themes = ['#1E3A5F', '#1F3B60', '#203C61', '#213D62'].map((c, i) => named(`blue ${String(i + 1)}`, 'vs-dark', surfaces(c)));
    const varieties = auditVariety([...themes, named('light', 'vs', surfaces('#FFFFFF'))]);
    assert.deepEqual(varieties.map((v) => [v.uiTheme, v.themes.length]), [['vs', 1], ['vs-dark', 4]]);
    const variety = varieties[1];
    assert.ok(variety);
    assert.deepEqual(variety.measures.map((m) => [m.measure, m.threshold]), [
      ['editor.background', 8], ['sideBar.background', 7], ['statusBar.background', null], ['activityBarBadge.background', 25], ['syntax', 18],
    ]);
    assert.equal(variety.measures[0]?.pairs.length, 6);
    const failures = varietyFailures(variety);
    assert.ok(failures.includes('editor.background: 4 themes in the blue family'));
    assert.ok(failures.some((f) => f.startsWith('syntax: blue 1 / blue 2 0.0 < 18')));
    assert.equal(failures.some((f) => f.startsWith('statusBar.background')), false);
  });

  test('a theme without a color that a measure needs is listed, and the measure left out', () => {
    const [variety] = auditVariety([named('a', 'vs-dark', surfaces('#1E3A5F')), named('b', 'vs-dark', { 'editor.background': '#5F1E3A' })]);
    assert.deepEqual(variety?.missing, ['b']);
    assert.deepEqual(variety.measures.map((m) => m.measure), ['editor.background', 'syntax']);
  });

  test('hue families: 8 sectors of 45° of the CIELAB hue, or neutral', () => {
    assert.deepEqual(['#808080', '#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#1E3A5F', '#0000FF'].map(hueFamily),
      ['neutral', 'red-orange', 'yellow', 'green', 'blue-green', 'blue', 'violet']);
  });
});
