// The checks on cases that the themes of 365 Day & Night do not show: failures, missing colors, the colors that
// VS Code shows for any theme, and the variety between themes.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { RENAMED_CHECKS, auditTheme, auditVariety, hueFamily, isFailure, terminalColor, tokenColors, varietyFailures } from '../src/audit.ts';
import type { Check, ThemeAudit } from '../src/audit.ts';
import { contrast, over } from '../src/color.ts';
import { UI_THEMES } from '../src/theme.ts';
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

/** What a check gives: its two colors as they show, its minimum and its status. */
const result = (audit: ThemeAudit, label: string) => {
  const { colors, minimum, status } = check(audit, label);
  return [colors?.join(' on '), minimum, status];
};
const modes = (colors: Record<string, string>, uiTheme: UiTheme = 'vs-dark') => (
  { general: auditTheme(theme(colors), uiTheme), strict: auditTheme(theme(colors), uiTheme, { strict: true }) }
);

// Each measure on a theme where the two modes differ: general mode follows VS Code 1.147.0, where the element is and in
// the color that it has there; strict mode keeps the colors, the backgrounds and the minimums of audit.py
describe('where VS Code shows a color, in general mode only', () => {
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

  test('the text of an inactive selection in high contrast: the color of selected text, with or without the focus', () => {
    // viewLine.ts adds inline-selected-text in a high contrast theme whatever the focus, and selections.ts colors it
    // with editor.selectionForeground; only the background follows the focus (selections.css)
    const selected = { 'editor.selectionForeground': '#000000', 'editor.inactiveSelectionBackground': '#163B63' };
    const label = 'Editor: text / inactive selection';
    const high = modes({ 'editor.background': '#000000', 'editor.foreground': '#FFFFFF', ...selected }, 'hc-black');
    assert.deepEqual(result(high.general, label), ['#000000 on #163B63', 7, 'fail']);
    // Strict mode keeps the text color of the editor, as audit.py does
    assert.deepEqual(result(high.strict, label), ['#FFFFFF on #163B63', 7, 'pass']);
    // The other theme types never draw selected text in its own color
    assert.deepEqual(result(modes({ ...DARK, ...selected }).general, label), ['#CDD6F4 on #163B63', 4.5, 'pass']);
  });

  test('inactive selection text uses the high contrast defaults in both theme types, and ordinary text otherwise', () => {
    const label = 'Editor: text / inactive selection';
    for (const [uiTheme, background, foreground, inactive, selected] of [
      ['hc-black', '#000000', '#FFFFFF', '#163B63', '#000000'],
      ['hc-light', '#FFFFFF', '#000000', '#C5D6E9', '#FFFFFF'],
    ] as const) {
      // editor.selectionForeground is deliberately absent: VS Code still supplies its high contrast default.
      const { general, strict } = modes({ 'editor.background': background, 'editor.foreground': foreground, 'editor.inactiveSelectionBackground': inactive }, uiTheme);
      assert.deepEqual(result(general, label), [`${selected} on ${inactive}`, 7, 'fail']);
      assert.equal(check(general, label).value, contrast(selected, inactive));
      assert.deepEqual(result(strict, label), [`${foreground} on ${inactive}`, 7, 'pass']);
    }
    for (const uiTheme of ['vs', 'vs-dark'] as const) {
      const { general } = modes({ ...DARK, 'editor.selectionForeground': '#000000', 'editor.inactiveSelectionBackground': '#163B63' }, uiTheme);
      assert.deepEqual(result(general, label), ['#CDD6F4 on #163B63', 4.5, 'pass']);
    }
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

// VS Code 1.147.0 shows its Modern UI by default (`workbench.experimental.modernUI`), with its default tab style and the
// AI features. The expected colors that mix two others were computed apart, or read on the screen when a test says so
describe('what the Modern UI shows with other colors than the classic layout, in general mode only', () => {
  const HIGH = { 'editor.background': '#000000', 'editor.foreground': '#FFFFFF' };
  const has = (audit: ThemeAudit, label: string) => audit.checks.some((c) => c.label === label);
  /** The result under its label in each mode, which the other mode does not have when they differ. */
  const both = ({ general, strict }: ReturnType<typeof modes>, label: string, former = label) => {
    assert.deepEqual([has(strict, label), has(general, former)], [label === former, label === former], `${label}, ${former}`);
    return [result(general, label), result(strict, former)];
  };

  test('the active tab of the editor: the text of the Modern UI, on the editor', () => {
    const colors = { ...DARK, 'tab.activeForeground': '#FFFFFF', 'tab.activeBackground': '#4E5D7C' };
    const labels = ['modernEditorTab.activeForeground / editor.background', 'tab.activeForeground / tab.activeBackground'] as const;
    assert.deepEqual(both(modes({ ...colors, 'modernEditorTab.activeForeground': '#6C7690' }), ...labels), [['#6C7690 on #1E1E2E', 4.5, 'fail'], ['#FFFFFF on #4E5D7C', 4.5, 'pass']]);
    // Without a color of its own, the text of a selected file, then the one of the interface
    const text = { ...colors, 'foreground': '#A7B0C0' };
    assert.equal(result(modes({ ...text, 'list.inactiveSelectionForeground': '#C0A7B0' }).general, labels[0])[0], '#C0A7B0 on #1E1E2E');
    assert.equal(result(modes(text).general, labels[0])[0], '#A7B0C0 on #1E1E2E');
    // It has the same colors in a group without the focus: there is nothing else to measure
    const unfocused = 'tab.unfocusedActiveForeground / tab.unfocusedActiveBackground';
    const { general, strict } = modes({ ...colors, 'tab.unfocusedActiveForeground': '#6B7484', 'tab.unfocusedActiveBackground': '#2A3040' });
    assert.deepEqual([has(general, unfocused), result(strict, unfocused)[0]], [false, '#6B7484 on #2A3040']);
  });

  test('the other tabs of the editor, in dark and light themes: their own color, on the strip of tabs', () => {
    const colors = { ...DARK, 'tab.inactiveForeground': '#9399B2', 'tab.inactiveBackground': '#11111B' };
    const labels = ['tab.inactiveForeground / editorGroupHeader.connectedTabsBackground', 'tab.inactiveForeground / tab.inactiveBackground'] as const;
    for (const uiTheme of ['vs', 'vs-dark'] as const) {
      assert.deepEqual(both(modes({ ...colors, 'editorGroupHeader.connectedTabsBackground': '#45475A' }, uiTheme), ...labels), [['#9399B2 on #45475A', 4.5, 'fail'], ['#9399B2 on #11111B', 4.5, 'pass']]);
    }
    // By default, the strip has the background that the theme gives to the tabs
    assert.equal(result(modes({ ...colors, 'editorGroupHeader.tabsBackground': '#313244' }).general, labels[0])[0], '#9399B2 on #313244');
  });

  test('the other tabs of the editor, in high contrast: the text color at 50%, which no theme can bring to 7:1', () => {
    const label = 'foreground (dimmed) / editorGroupHeader.connectedTabsBackground';
    const former = 'tab.inactiveForeground / tab.inactiveBackground';
    // Both colors were read on the screen. High contrast themes have no strip by default: the editor shows
    for (const [uiTheme, background, foreground, shown, ratio] of [
      ['hc-black', '#000000', '#FFA500', '#805300', 3.16], ['hc-light', '#FFFFFF', '#0000FF', '#8080FF', 3.26],
      // The best of a light and of a dark text
      ['hc-black', '#000000', '#FFFFFF', '#808080', 5.32], ['hc-light', '#FFFFFF', '#000000', '#808080', 3.95],
    ] as const) {
      const colors = { 'editor.background': background, 'editor.foreground': foreground, 'foreground': foreground, 'tab.inactiveForeground': '#FF0000', 'tab.inactiveBackground': background };
      const { general, strict } = modes(colors, uiTheme);
      const dimmed = check(general, label);
      assert.deepEqual({ ...dimmed, value: dimmed.value?.toFixed(2) }, { label, value: ratio.toFixed(2), minimum: 7, status: 'fail', colors: [shown, background], information: true });
      assert.equal(isFailure(dimmed), false);
      // Not their own color, which strict mode measures
      assert.deepEqual([has(general, former), has(strict, label), result(strict, former)[0]], [false, false, `#FF0000 on ${background}`]);
      // On the strip that the theme gives
      assert.equal(check(modes({ ...colors, 'editorGroupHeader.connectedTabsBackground': '#767676' }, uiTheme).general, label).colors?.[1], '#767676');
    }
    assert.equal(has(modes(DARK).general, label), false, 'only in high contrast');
  });

  test('the titles of the panel: the active one on the panel, the others on the strip of tabs', () => {
    const colors = {
      ...DARK, 'panel.background': '#161A23', 'panelTitle.activeForeground': '#F0F2F6', 'panelTitle.inactiveForeground': '#97A0B3',
      'modernTab.activeForeground': '#6F7A8E', 'editorGroupHeader.connectedTabsBackground': '#3A4357',
    };
    const audits = modes(colors);
    assert.deepEqual(both(audits, 'modernTab.activeForeground / panel.background', 'panelTitle.activeForeground / panel.background'), [['#6F7A8E on #161A23', 4.5, 'fail'], ['#F0F2F6 on #161A23', 4.5, 'pass']]);
    assert.deepEqual(both(audits, 'panelTitle.inactiveForeground / editorGroupHeader.connectedTabsBackground', 'panelTitle.inactiveForeground / panel.background'), [['#97A0B3 on #3A4357', 4.5, 'fail'], ['#97A0B3 on #161A23', 4.5, 'pass']]);
  });

  test('the Activity Bar: each icon on its background, with 3:1 in every theme type', () => {
    const active = ['modernActivityBarItem.activeForeground / active item', 'activityBar.foreground / activityBar.background'] as const;
    const inactive = ['activityBar.inactiveForeground / modernActivityBar.background', 'activityBar.inactiveForeground / activityBar.background'] as const;
    const icons = {
      'activityBar.background': '#1B2029', 'activityBar.foreground': '#8A93A8', 'activityBar.inactiveForeground': '#7C879C',
      'modernActivityBar.background': '#2C3548', 'modernActivityBarItem.activeForeground': '#9FB4E0', 'modernActivityBarItem.activeBackground': '#0F1218',
    };
    const item = { 'activityBar.activeBackground': '#5A6B92' };
    const dark = modes({ ...DARK, ...icons, ...item });
    assert.deepEqual(both(dark, ...active), [['#9FB4E0 on #5A6B92', 3, 'fail'], ['#8A93A8 on #1B2029', 4.5, 'pass']]);
    assert.deepEqual(both(dark, ...inactive), [['#7C879C on #2C3548', 3, 'pass'], ['#7C879C on #1B2029', 4.5, 'pass']]);
    // The background of the active icon, when the theme only gives the one of the Modern UI, and a transparent one
    assert.deepEqual(result(modes({ ...DARK, ...icons }).general, active[0]), ['#9FB4E0 on #0F1218', 3, 'pass']);
    assert.deepEqual(result(modes({ ...DARK, ...icons, 'activityBar.activeBackground': '#5A6B9280' }).general, active[0])[0], '#9FB4E0 on #43506D');
    // The default of the Modern UI is the background of its active tabs, the one of a selected file
    const fewer = Object.fromEntries(Object.entries(icons).filter(([key]) => key !== 'modernActivityBarItem.activeBackground'));
    assert.deepEqual(result(modes({ ...DARK, ...fewer, 'list.inactiveSelectionBackground': '#313244' }).general, active[0])[0], '#9FB4E0 on #313244');
    // In high contrast, the active icon has no background of its own, even when the theme gives one
    const high = modes({ ...HIGH, ...icons, ...item }, 'hc-black');
    assert.deepEqual(both(high, ...active), [['#9FB4E0 on #2C3548', 3, 'pass'], ['#8A93A8 on #1B2029', 7, 'fail']]);
    assert.deepEqual(both(high, ...inactive), [['#7C879C on #2C3548', 3, 'pass'], ['#7C879C on #1B2029', 7, 'fail']]);
  });

  test('the badge of the Activity Bar shows text, and keeps its minimum', () => {
    const badge = { 'activityBarBadge.background': '#2B3346', 'activityBarBadge.foreground': '#8A93A8' };
    const label = 'activityBarBadge.foreground / activityBarBadge.background';
    assert.deepEqual(both(modes({ ...DARK, ...badge }), label), [['#8A93A8 on #2B3346', 4.5, 'fail'], ['#8A93A8 on #2B3346', 4.5, 'fail']]);
    assert.deepEqual(both(modes({ ...HIGH, ...badge }, 'hc-black'), label), [['#8A93A8 on #2B3346', 7, 'fail'], ['#8A93A8 on #2B3346', 7, 'fail']]);
  });

  test('the section titles of the side bar: on the side bar, without a background of their own', () => {
    const colors = { ...DARK, 'sideBar.background': '#4A556B', 'sideBarSectionHeader.background': '#101218', 'sideBarSectionHeader.foreground': '#9AA3B5' };
    const labels = ['sideBarSectionHeader.foreground / sideBar.background', 'sideBarSectionHeader.foreground / sideBarSectionHeader.background'] as const;
    assert.deepEqual(both(modes(colors), ...labels), [['#9AA3B5 on #4A556B', 4.5, 'fail'], ['#9AA3B5 on #101218', 4.5, 'pass']]);
  });

  test('the unstyled text of the debug console: the text of the panel, then of the side bar, then of the interface', () => {
    const colors = { ...DARK, 'panel.background': '#161A23', 'selection.background': '#6C7BC466', 'foreground': '#A7B0C0', 'terminal.foreground': '#FFFFFF' };
    const label = 'Debug console: foreground';
    const shown = (more: Record<string, string>) => [label, `${label} selected`].map((l) => result(modes({ ...colors, ...more }).general, l));
    assert.deepEqual(shown({ 'sideBar.foreground': '#5E6A80', 'surface.foreground': '#7183A3' }), [['#7183A3 on #161A23', 4.5, 'pass'], ['#7183A3 on #384163', 4.5, 'fail']]);
    assert.deepEqual(shown({ 'sideBar.foreground': '#5E6A80' }).map(([text]) => text), ['#5E6A80 on #161A23', '#5E6A80 on #384163']);
    assert.deepEqual(shown({}).map(([text]) => text), ['#A7B0C0 on #161A23', '#A7B0C0 on #384163']);
    const { strict } = modes({ ...colors, 'terminal.background': '#0E1119', 'surface.foreground': '#7183A3' });
    assert.deepEqual(result(strict, label), ['#FFFFFF on #0E1119', 4.5, 'pass']);
  });

  test('the Command Center: its text at 60%, on the title bar', () => {
    const label = 'Command center: text';
    const colors = { ...DARK, 'titleBar.activeBackground': '#2B3242', 'commandCenter.background': '#0B0D12' };
    assert.deepEqual(both(modes({ ...colors, 'commandCenter.foreground': '#B9C2D3' }), label), [['#808899 on #2B3242', 4.5, 'fail'], ['#B9C2D3 on #2B3242', 4.5, 'pass']]);
    assert.deepEqual(result(modes({ ...colors, 'commandCenter.foreground': '#E8ECF4' }).general, label), ['#9CA2AD on #2B3242', 4.5, 'pass']);
    // By default, the text of the title bar
    assert.deepEqual(result(modes({ ...colors, 'titleBar.activeForeground': '#B9C2D3' }).general, label), ['#808899 on #2B3242', 4.5, 'fail']);
    const light = modes({ 'editor.background': '#FFFFFF', 'editor.foreground': '#000000', 'titleBar.activeBackground': '#EDE6D6', 'commandCenter.foreground': '#1A1712' }, 'vs');
    assert.deepEqual(result(light.general, label), ['#6E6A60 on #EDE6D6', 4.5, 'fail']);
    assert.equal(isFailure(check(light.general, label)), true);
    // The title bar is on the editor when it is transparent
    assert.equal(check(modes({ ...colors, 'titleBar.activeBackground': '#2B324280' }).general, label).colors?.[1], '#252838');
  });

  test('the Command Center in high contrast: a failure when the theme is dark, an information when it is light', () => {
    const label = 'Command center: text';
    // #DF9999 and #665C00 were read on the screen
    for (const [uiTheme, title, text, shown, ratio, status, information] of [
      ['hc-black', '#000000', '#FFFFFF', '#999999', 7.37, 'pass', undefined], ['hc-black', '#0A0C10', '#F0F3F6', '#94979A', 6.67, 'fail', undefined],
      ['hc-black', '#181818', '#FFFFFF', '#A3A3A3', 7.04, 'pass', undefined], ['hc-black', '#191919', '#FFFFFF', '#A3A3A3', 6.97, 'fail', undefined],
      ['hc-light', '#FFFFFF', '#000000', '#666666', 5.74, 'fail', true],
      ['hc-black', '#B00000', '#FFFFFF', '#DF9999', 3.22, 'fail', undefined], ['hc-light', '#FFE600', '#000000', '#665C00', 5.35, 'fail', true],
      // The type of the theme decides, not its colors: an information on a dark title bar too
      ['hc-light', '#000000', '#FFFFFF', '#999999', 7.37, 'pass', true], ['hc-light', '#000000', '#333333', '#1F1F1F', 1.27, 'fail', true],
    ] as const) {
      const measured = check(modes({ 'editor.background': title, 'editor.foreground': text, 'titleBar.activeBackground': title, 'commandCenter.foreground': text }, uiTheme).general, label);
      assert.deepEqual([measured.colors, measured.value?.toFixed(2), measured.minimum, measured.status, measured.information], [[shown, title], ratio.toFixed(2), 7, status, information]);
      assert.equal(isFailure(measured), status === 'fail' && information === undefined);
    }
  });

  test('the Command Center of an inactive window: no style sheet reads its color', () => {
    const label = 'Command center: text (inactive window)';
    const { general, strict } = modes({ ...DARK, 'titleBar.inactiveBackground': '#333B4D', 'commandCenter.inactiveForeground': '#5A6478' });
    assert.deepEqual([has(general, label), result(strict, label)[0]], [false, '#5A6478 on #333B4D']);
  });

  test('a former label has its new ones in general mode, and only a check that is gone has none', () => {
    const labels = (strict: boolean) => new Set(UI_THEMES.flatMap((uiTheme) => auditTheme(theme(DARK), uiTheme, { strict }).checks.map((c) => c.label)));
    const [general, strict] = [labels(false), labels(true)];
    // Without the checks that ask a theme to set a key, a rule or a style, in strict mode only
    const gone = [...strict].filter((label) => !general.has(label) && !/^(?:Required|Style|Semantic|Status bar button)/.test(label));
    const removed = ['tab.unfocusedActiveForeground / tab.unfocusedActiveBackground', 'Command center: text (inactive window)'];
    assert.deepEqual(gone.sort(), [...RENAMED_CHECKS.keys(), ...removed].sort());
    // Strict mode only has the symbols, the syntax and the terminal colors that the theme sets
    assert.deepEqual([...general].filter((label) => !strict.has(label) && !/^(?:Symbol|Style|Terminal|Token)/.test(label)).sort(), [...RENAMED_CHECKS.values()].flat().sort());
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
