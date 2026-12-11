// The details of the results (src/details.ts): what each check measures, where its minimum comes from, and where its
// colors come from. Each kind of source has an example with the values expected; verifyDetails() then takes every step
// again for every result of whole themes. The report itself does not change: test/golden.test.ts compares it with the
// one of the published version.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { MIN_DELTA_E_2000, auditTheme, auditWithDetails } from '../src/audit.ts';
import { extensionColors } from '../src/colors.ts';
import { MINIMUMS, dim } from '../src/details.ts';
import type { CheckDetails, ReportDetails, ThemeDetails, TracedColor } from '../src/details.ts';
import * as api from '../src/index.ts';
import { auditInputs, auditInputsWithDetails } from '../src/report.ts';
import type { Report } from '../src/report.ts';
import { UI_THEMES, loadTheme, loadThemeSources } from '../src/theme.ts';
import type { Theme, UiTheme } from '../src/theme.ts';
import { VSCODE_COLORS } from '../src/vscode-colors.ts';
import { verifyDetails } from './details.ts';
import type { Seen } from './details.ts';
import { drawn } from './golden-control.ts';
import { schemaErrors, validateReport } from './report-schema.ts';
import { EXTENSION, zip } from './zip.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ORACLE = 'test/data/oracle-extension';
const FIXTURES = 'test/data/golden/fixtures';
const temp = mkdtempSync(join(tmpdir(), 'vscode-theme-audit-details-'));
after(() => { rmSync(temp, { recursive: true, force: true }); });

function write(path: string, content: unknown): string {
  const file = join(temp, path);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  return file;
}

const BASE = { 'editor.background': '#1E1E2E', 'editor.foreground': '#CDD6F4' };
const BACKGROUND: TracedColor = { color: '#1E1E2E', source: { kind: 'key', key: 'editor.background', origin: 'theme', file: 0 } };
/** The gutter of a theme that gives it no background: the default reads the one of the editor. */
const GUTTER: TracedColor = { color: '#1E1E2E', source: { kind: 'key', key: 'editorGutter.background', origin: 'derived', reads: [BACKGROUND] } };
let files = 0;

/** A theme written in a file, audited with its details. */
function audit(content: { colors?: Record<string, unknown>; [key: string]: unknown }, uiTheme: UiTheme = 'vs-dark', options: Parameters<typeof auditTheme>[2] = {}) {
  const { theme, sources } = loadThemeSources(write(`theme-${String(files++)}.json`, { ...content, colors: { ...BASE, ...content.colors } }));
  const result = auditWithDetails(theme, uiTheme, options, sources);
  verifyDetails({ theme, uiTheme, strict: options.strict === true, ...(options.registry ? { registry: options.registry } : {}), ...result, files: true });
  return {
    theme,
    ...result,
    /** The result and the details of a check, found by its label only to read them in the tests. */
    check: (label: string) => {
      const index = result.audit.checks.findIndex((check) => check.label === label);
      const [check, detail] = [result.audit.checks[index], result.details.checks[index]];
      assert.ok(check && detail, label);
      return { check, detail, colors: colorsOf(detail) };
    },
  };
}

function colorsOf(detail: CheckDetails): [TracedColor, TracedColor] {
  return 'colors' in detail ? detail.colors : [{ color: undefined, source: { kind: 'token', scope: '' } }, { color: undefined, source: { kind: 'token', scope: '' } }];
}

describe('where a color comes from', () => {
  test('a key that the theme sets, and one that VS Code gives, alone or from other keys', () => {
    const content = { colors: { 'editorLineNumber.foreground': '#585B70', 'badge.foreground': '#FFFFFF' } };
    const { check } = audit(content);
    const number = { color: '#585B70', source: { kind: 'key', key: 'editorLineNumber.foreground', origin: 'theme', file: 0 } };
    assert.deepEqual(check('Line numbers').colors, [number, GUTTER]);
    // Strict mode measures them on the editor, not on its gutter
    assert.deepEqual(audit(content, 'vs-dark', { strict: true }).check('Line numbers').colors, [number, BACKGROUND]);
    assert.deepEqual(check('badge.foreground / badge.background').colors[1], { color: '#4D4D4D', source: { kind: 'key', key: 'badge.background', origin: 'default' } });
    // A chain of defaults, down to the color that it starts from, then composed since it is transparent
    const placeholder = check('Inline chat: placeholder').colors[0];
    assert.ok(placeholder.source.kind === 'composed');
    assert.deepEqual([placeholder.color, placeholder.source.on.color, placeholder.source.color], ['#848484', '#3C3C3C', {
      color: '#CCCCCC80',
      source: {
        kind: 'key', key: 'inlineChatInput.placeholderForeground', origin: 'derived',
        reads: [{
          color: '#CCCCCC80',
          source: {
            kind: 'key', key: 'input.placeholderForeground', origin: 'derived',
            reads: [{ color: '#CCCCCC', source: { kind: 'key', key: 'foreground', origin: 'default' } }],
          },
        }],
      },
    }]);
  });

  test('a file that the theme includes, and what it removes or sets again', () => {
    const base = write('base.json', { colors: { 'editorCursor.foreground': '#F5E0DC', 'focusBorder': '#89B4FA', 'badge.background': '#F38BA8' }, tokenColors: [{ name: 'Strings', scope: 'string', settings: { foreground: '#A6E3A1' } }] });
    const { check, theme } = audit({ include: './base.json', colors: { 'focusBorder': '#B4BEFE', 'badge.background': 'default' } });
    assert.equal(theme.files[1], base);
    assert.deepEqual(check('Cursor').colors[0].source, { kind: 'key', key: 'editorCursor.foreground', origin: 'theme', file: 1 });
    assert.deepEqual(check('Focus indicator').colors[0].source, { kind: 'key', key: 'focusBorder', origin: 'theme', file: 0 });
    assert.deepEqual(check('badge.foreground / badge.background').colors[1].source, { kind: 'key', key: 'badge.background', origin: 'default' });
    // In general mode, the weakest context of the category: the first one, here, since one rule colors them all
    assert.deepEqual(check('Token: string').colors[0].source, { kind: 'token', scope: 'source.ts meta.block.ts string.quoted.single.ts', rule: { index: 0, selector: 'string', name: 'Strings', file: 1 } });
  });

  test('a value that VS Code replaces by another color', () => {
    const { check } = audit({ colors: { 'button.background': 'blue' } });
    assert.deepEqual(check('button.foreground / button.background').colors[1], { color: '#FF0000', source: { kind: 'key', key: 'button.background', origin: 'theme', file: 0, written: 'blue' } });
  });

  test('a default that the extension contributes, and not the one of VS Code', () => {
    const folder = join(temp, 'contributes');
    write('contributes/package.json', { contributes: { colors: [{ id: 'symbolIcon.goldenForeground', description: 'd', defaults: { dark: '#FFD700', light: 'focusBorder' } }] } });
    const registry = { ...VSCODE_COLORS, ...extensionColors(folder).colors };
    assert.deepEqual(audit({}, 'vs-dark', { registry }).check('Symbol: symbolIcon.goldenForeground / side bar').colors[0],
      { color: '#FFD700', source: { kind: 'key', key: 'symbolIcon.goldenForeground', origin: 'default', contributed: true } });
    const light = audit({}, 'vs', { registry }).check('Symbol: symbolIcon.goldenForeground / side bar').colors[0].source;
    assert.ok(light.kind === 'key' && light.origin === 'derived' && light.contributed === true);
    assert.deepEqual(light.reads?.map((read) => read.source), [{ kind: 'key', key: 'focusBorder', origin: 'default' }]);
  });

  test('a color that a view or the audit takes from another key', () => {
    // VS Code: a terminal without background shows the one of the panel, and a notebook cell the editor in high contrast
    const { check } = audit({ colors: { 'panel.background': '#11111B' } });
    const { source } = check('Terminal: text / background').colors[1];
    assert.ok(source.kind === 'fallback' && source.by === 'vscode');
    assert.deepEqual([source.missing, source.used], [
      { color: undefined, source: { kind: 'key', key: 'terminal.background', origin: 'none' } },
      { color: '#11111B', source: { kind: 'key', key: 'panel.background', origin: 'theme', file: 0 } },
    ]);
    const cell = audit({}, 'hc-black').check('Notebook: text / cell').colors[1].source;
    assert.ok(cell.kind === 'fallback' && cell.by === 'vscode' && cell.used.source.kind === 'key' && cell.used.source.key === 'editor.background');
    // The audit: the selected text of the terminal keeps its color when the theme gives no other
    const selected = audit({ colors: { 'terminal.selectionBackground': '#45475A' } }).check('Terminal: selected text').colors[0].source;
    assert.ok(selected.kind === 'fallback' && selected.by === 'audit' && selected.missing.source.kind === 'key' && selected.missing.source.key === 'terminal.selectionForeground');
    // The same for the text found, which keeps its syntax color when the theme gives no other
    for (const [label, key, background] of [['Find: text / current match', 'editor.findMatchForeground', 'editor.findMatchBackground'], ['Find: text / other matches', 'editor.findMatchHighlightForeground', 'editor.findMatchHighlightBackground']] as const) {
      const found = (colors: Record<string, string>) => audit({ colors: { [background]: '#3A3320', ...colors } }).check(label).colors[0];
      assert.deepEqual(found({}), {
        color: '#CDD6F4',
        source: { kind: 'fallback', by: 'audit', missing: { color: undefined, source: { kind: 'key', key, origin: 'none' } }, used: { color: '#CDD6F4', source: { kind: 'key', key: 'editor.foreground', origin: 'theme', file: 0 } } },
      });
      assert.deepEqual(found({ [key]: '#FFF4D6' }), { color: '#FFF4D6', source: { kind: 'key', key, origin: 'theme', file: 0 } });
    }
  });

  test('a second key is not read when the first one has a color: its default may be one that cannot be resolved', () => {
    const loop = { 'loop.a': 'loop.b', 'loop.b': 'loop.a' };
    const registry = { ...VSCODE_COLORS, ...loop, 'editor.wordHighlightBorder': 'loop.a' };
    const { check } = audit({ colors: { 'editor.selectionHighlightBorder': '#89B4FA' } }, 'vs-dark', { registry });
    assert.deepEqual(check('Occurrences: border').colors[0], { color: '#89B4FA', source: { kind: 'key', key: 'editor.selectionHighlightBorder', origin: 'theme', file: 0 } });
    // It is read, and its default refused, when the first one has none: as in 0.2.1
    assert.throws(() => audit({}, 'vs-dark', { registry }), /The default of loop\.a depends on itself/);
    // The same for the selected text of the terminal, whose second key is also the one of another check
    const selected = audit({ colors: { 'terminal.selectionBackground': '#45475A', 'terminal.selectionForeground': '#FFFFFF' } }).check('Terminal: selected text').colors[0];
    assert.deepEqual(selected.source, { kind: 'key', key: 'terminal.selectionForeground', origin: 'theme', file: 0 });
  });

  test('a transparent color, composed on what is under it', () => {
    const { check } = audit({ colors: { 'editor.selectionBackground': '#CDD6F440', 'editorLineNumber.foreground': '#CDD6F480' } });
    const selection = { color: '#4A4C60', source: { kind: 'composed', color: { color: '#CDD6F440', source: { kind: 'key', key: 'editor.selectionBackground', origin: 'theme', file: 0 } }, on: BACKGROUND } };
    assert.deepEqual(check('Editor: selected text').colors[1], selection);
    assert.deepEqual(check('Editor: selection visible on the background').colors, [selection, BACKGROUND]);
    assert.deepEqual(check('Line numbers').colors[0], { color: '#767A91', source: { kind: 'composed', color: { color: '#CDD6F480', source: { kind: 'key', key: 'editorLineNumber.foreground', origin: 'theme', file: 0 } }, on: GUTTER } });
    // A transparent side bar is on the editor, and the selection of its list on both
    const list = audit({ colors: { 'sideBar.background': '#CDD6F41A', 'list.activeSelectionBackground': '#89B4FA40', 'list.activeSelectionForeground': '#FFFFFF' } }).check('list.activeSelectionForeground / list.activeSelectionBackground').colors[1];
    const side = { color: '#303142', source: { kind: 'composed', color: { color: '#CDD6F41A', source: { kind: 'key', key: 'sideBar.background', origin: 'theme', file: 0 } }, on: BACKGROUND } };
    assert.deepEqual(list, { color: '#465270', source: { kind: 'composed', color: { color: '#89B4FA40', source: { kind: 'key', key: 'list.activeSelectionBackground', origin: 'theme', file: 0 } }, on: side } });
    // An alpha of FF is not a composition
    assert.deepEqual(audit({ colors: { 'editorLineNumber.foreground': '#585B70FF' } }).check('Line numbers').colors[0].source, { kind: 'key', key: 'editorLineNumber.foreground', origin: 'theme', file: 0 });
  });

  test('a text of the terminal that xterm.js adjusts, only when it does', () => {
    const colors = { 'terminal.background': '#1E1E2E', 'terminal.ansiBlue': '#2A2A5A', 'terminal.ansiGreen': '#A6E3A1' };
    const { check } = audit({ colors });
    const [blue, background] = check('Terminal ANSI Blue').colors;
    assert.ok(blue.source.kind === 'terminal');
    assert.equal(blue.source.minimum, 4.5);
    assert.deepEqual(blue.source.color, { color: '#2A2A5A', source: { kind: 'key', key: 'terminal.ansiBlue', origin: 'theme', file: 0 } });
    assert.deepEqual(blue.source.on, background);
    assert.ok(blue.color !== '#2A2A5A');
    assert.equal(check('Terminal ANSI Green').colors[0].source.kind, 'key');
    // Strict mode measures the color of the theme
    assert.deepEqual(audit({ colors }, 'vs-dark', { strict: true }).check('Terminal ANSI Blue').colors[0], { color: '#2A2A5A', source: { kind: 'key', key: 'terminal.ansiBlue', origin: 'theme', file: 0 } });
    // The selected text is adjusted too, on its selection
    const selection = { 'terminal.background': '#0E1119', 'terminal.selectionBackground': '#65116E', 'terminal.selectionForeground': '#6524E9' };
    const written = { color: '#6524E9', source: { kind: 'key', key: 'terminal.selectionForeground', origin: 'theme', file: 0 } };
    const on = { color: '#65116E', source: { kind: 'key', key: 'terminal.selectionBackground', origin: 'theme', file: 0 } };
    assert.deepEqual(audit({ colors: selection }).check('Terminal: selected text').colors, [{ color: '#B798F7', source: { kind: 'terminal', color: written, on, minimum: 4.5 } }, on]);
    assert.deepEqual(audit({ colors: selection }, 'vs-dark', { strict: true }).check('Terminal: selected text').colors, [written, on]);
  });

  test('the TextMate rule that sets a color, which may not be the most specific one', () => {
    const tokenColors = [
      { settings: { foreground: '#FF00FF' } },
      { name: 'Keywords', scope: 'storage, keyword', settings: { foreground: '#CBA6F7' } },
      { scope: ['keyword.operator'], settings: { fontStyle: 'bold' } },
      { scope: 'source.ts keyword.operator', settings: { foreground: '#00FF00' } },
    ];
    const { check } = audit({ tokenColors });
    // The rule of keyword.operator sets a style only: the color still comes from the rule of keyword
    assert.deepEqual(check('Token: operator').colors[0], { color: '#CBA6F7', source: { kind: 'token', scope: 'keyword.operator', rule: { index: 1, selector: 'keyword', name: 'Keywords', file: 0 } } });
    // No rule: the default color of vscode-textmate is the text color of the editor
    const { source } = check('Token: string').colors[0];
    assert.deepEqual(source, {
      kind: 'fallback', by: 'vscode', missing: { color: undefined, source: { kind: 'token', scope: 'source.ts meta.block.ts string.quoted.single.ts' } },
      used: { color: '#CDD6F4', source: { kind: 'key', key: 'editor.foreground', origin: 'theme', file: 0 } },
    });
    // Strict mode: no color at all, except for variables, which take the text color
    const strict = audit({ tokenColors }, 'vs-dark', { strict: true });
    assert.deepEqual([strict.check('Token: string').check.status, strict.check('Token: string').colors[0]], ['missing', { color: undefined, source: { kind: 'token', scope: 'string' } }]);
    const variable = strict.check('Token: variable').colors[0].source;
    assert.ok(variable.kind === 'fallback' && variable.by === 'audit');
  });

  test('a rule with an empty scope gives a default color, that strict mode does not count', () => {
    const content = { tokenColors: [{ scope: ' ', settings: { foreground: '#FAB387' } }] };
    assert.deepEqual(audit(content).check('Token: string').colors[0], { color: '#FAB387', source: { kind: 'token', scope: 'source.ts meta.block.ts string.quoted.single.ts', rule: { index: 0, selector: '', file: 0 } } });
    assert.equal(audit(content, 'vs-dark', { strict: true }).check('Token: string').check.status, 'missing');
  });

  test('a semantic rule, the last one of a selector, and the file that sets it', () => {
    write('semantic.json', { semanticTokenColors: { parameter: '#FF0000', enumMember: '#94E2D5' } });
    const { check } = audit({ include: './semantic.json', semanticHighlighting: true, semanticTokenColors: { parameter: { foreground: '#EBA0AC', italic: true } } });
    assert.deepEqual(check('Semantic: parameter').colors[0], { color: '#EBA0AC', source: { kind: 'semantic', selector: 'parameter', file: 0 } });
    assert.deepEqual(check('Semantic: enumMember').colors[0], { color: '#94E2D5', source: { kind: 'semantic', selector: 'enumMember', file: 1 } });
  });

  test('a text that VS Code draws partly transparent, with the color of the theme and the one under it', () => {
    const title = { color: '#2B3242', source: { kind: 'key', key: 'titleBar.activeBackground', origin: 'theme', file: 0 } };
    const text = { color: '#B9C2D3', source: { kind: 'key', key: 'commandCenter.foreground', origin: 'theme', file: 0 } };
    const colors = { 'titleBar.activeBackground': '#2B3242', 'commandCenter.foreground': '#B9C2D3' };
    assert.deepEqual(audit({ colors }).check('Command center: text').colors, [{ color: '#808899', source: { kind: 'dimmed', color: text, on: title, percent: 60 } }, title]);
    // Strict mode measures the color of the theme
    assert.deepEqual(audit({ colors }, 'vs-dark', { strict: true }).check('Command center: text').colors, [text, title]);
    const { colors: [tab], detail } = audit({ colors: { foreground: '#FFA500' } }, 'hc-black').check('foreground (dimmed) / editorGroupHeader.connectedTabsBackground');
    assert.ok(tab.source.kind === 'dimmed');
    assert.deepEqual([tab.source.percent, tab.source.color], [50, { color: '#FFA500', source: { kind: 'key', key: 'foreground', origin: 'theme', file: 0 } }]);
    assert.equal(detail.minimum, MINIMUMS.textDimmed);
    assert.deepEqual([MINIMUMS.textDimmed.value, MINIMUMS.textDimmed.criterion, MINIMUMS.textDimmed.policy], [7, '1.4.6', 'information']);
  });

  test('the color of a text at 50% or 60% is the exact mix, rounded once with the halves up', () => {
    const color = (value: string): TracedColor => ({ color: value, source: { kind: 'key', key: 'foreground', origin: 'theme' } });
    const mixed = (top: string, under: string, percent: number) => dim(color(top), color(under), percent).color;
    // Read on the screen of VS Code 1.147.0: 165 at 50% over 0 is 82.5, and shows as 83
    assert.deepEqual([mixed('#FFA500', '#000000', 50), mixed('#0000FF', '#FFFFFF', 50), mixed('#FFFFFF', '#B00000', 60), mixed('#000000', '#FFE600', 60)], ['#805300', '#8080FF', '#DF9999', '#665C00']);
    // A color with its own transparency has both
    assert.equal(mixed('#2F2A20E6', '#E2D9C4', 60), '#817A6B');
    // Every value of a channel over several others, with the formula of the golden control
    const hex = (value: number) => value.toString(16).padStart(2, '0').toUpperCase();
    for (let value = 0; value < 256; value++) {
      for (const under of [0, 1, 37, 128, 200, 254, 255]) {
        for (const alpha of ['', '00', '01', '80', 'E6']) {
          const [top, on] = [`#${hex(value)}${hex(255 - value)}00${alpha}`, `#${hex(under)}${hex(under)}${hex(255 - under)}`];
          for (const percent of [50, 60]) assert.equal(mixed(top, on, percent), drawn(top, on, percent), `${top} on ${on}`);
        }
      }
    }
    // No color without the two of them
    for (const [top, under] of [[undefined, '#000000'], ['#FFFFFF', undefined]] as const) {
      assert.equal(dim({ ...color(''), color: top }, { ...color(''), color: under }, 50).color, undefined);
    }
  });

  test('a color that nothing gives', () => {
    const { check, detail, colors } = audit({}).check('Find: border of the current match');
    assert.deepEqual([check.status, detail.measure], ['missing', 'contrast']);
    assert.deepEqual(colors[0], { color: undefined, source: { kind: 'key', key: 'editor.findMatchBorder', origin: 'none' } });
    // In strict mode, a default of VS Code does not count
    assert.deepEqual(audit({}, 'vs-dark', { strict: true }).check('Line numbers').colors[0], { color: undefined, source: { kind: 'key', key: 'editorLineNumber.foreground', origin: 'unset' } });
    // The audit tried two keys
    const { source } = audit({}).check('Occurrences: border').colors[0];
    assert.ok(source.kind === 'fallback' && source.used.color === undefined && source.used.source.kind === 'key' && source.used.source.key === 'editor.wordHighlightBorder');
  });
});

describe('what a check measures, and where its minimum comes from', () => {
  const minimumOf = (label: string, uiTheme: UiTheme = 'vs-dark', strict = false, content = {}) => audit(content, uiTheme, { strict }).check(label).detail.minimum;

  test('WCAG 1.4.3 for a text, 1.4.6 by choice of the audit in high contrast and in strict mode', () => {
    assert.deepEqual(minimumOf('Editor: text / background'), { value: 4.5, criterion: '1.4.3', policy: 'wcag', reason: 'text' });
    assert.equal(minimumOf('Editor: text / background', 'hc-black'), MINIMUMS.textHighContrast);
    assert.equal(minimumOf('Editor: text / background', 'hc-black', true), MINIMUMS.textHighContrast);
    assert.equal(minimumOf('Editor: text / background', 'vs-dark', true), MINIMUMS.textStrict);
    assert.deepEqual([MINIMUMS.textHighContrast, MINIMUMS.textStrict].map((m) => [m.value, m.criterion, m.policy]), [[7, '1.4.6', 'project'], [7, '1.4.6', 'strict']]);
    // The only text of 1.4.3 in high contrast, by a documented choice
    assert.equal(minimumOf('Debug console: errorForeground selected', 'hc-light'), MINIMUMS.consoleSelectedText);
    assert.equal(minimumOf('Debug console: errorForeground selected'), MINIMUMS.text);
  });

  test('3 is WCAG 1.4.11 for an icon, and a rule of the project for a text or a selection', () => {
    const labels = new Map<string, Set<string>>();
    for (const uiTheme of UI_THEMES) {
      const { audit: result, details } = audit({ semanticHighlighting: true, semanticTokenColors: { parameter: '#EBA0AC' } }, uiTheme);
      result.checks.forEach((check, i) => {
        const minimum = details.checks[i]?.minimum;
        if (check.minimum !== 3 || !minimum) return;
        const name = Object.entries(MINIMUMS).find(([, m]) => m === minimum)?.[0] ?? '?';
        // One name for each group of checks on several keys
        const group = check.label.replace(/^(Symbol:|Testing:|Git graph:|Indicator|Token:) .*?( selected)?$/, '$1 …$2');
        labels.set(name, (labels.get(name) ?? new Set()).add(group));
      });
    }
    assert.deepEqual(Object.fromEntries([...labels].map(([name, set]) => [name, [...set].sort()])), {
      nonText: ['Cursor', 'Find: border of the current match', 'Focus indicator', 'Git graph: …', 'Indicator …', 'Merge: handled conflict', 'Merge: unhandled conflict', 'Notebook: border of the focused cell', 'Symbol: …', 'Testing: …',
        'activityBar.inactiveForeground / modernActivityBar.background', 'modernActivityBarItem.activeForeground / active item'],
      ansiBlack: ['Terminal ANSI Black', 'Terminal ANSI BrightBlack'],
      gitIgnored: ['gitDecoration.ignoredResourceForeground / sideBar.background'],
      gitSelected: ['added', 'conflicting', 'deleted', 'modified', 'untracked'].map((state) => `gitDecoration.${state}ResourceForeground / list.inactiveSelectionBackground`),
      syntaxSelected: ['Semantic: parameter selected', 'Token: … selected'],
      occurrencesHighContrast: ['Occurrences: border'],
      selectionVisibleHighContrast: ['Editor: selection visible on the background', 'Terminal: selection visible'],
    });
    for (const name of ['ansiBlack', 'gitIgnored', 'gitSelected', 'syntaxSelected', 'occurrencesHighContrast', 'selectionVisibleHighContrast'] as const) {
      assert.deepEqual([MINIMUMS[name].policy, MINIMUMS[name].undocumented, 'criterion' in MINIMUMS[name]], ['project', true, false], name);
    }
  });

  test('a numeric minimum is not always a contrast ratio', () => {
    const { check } = audit({ colors: { '365DayNight.statusBarButton': '#FFFFFF', 'statusBar.foreground': '#CDD6F4', 'statusBar.background': '#11111B' } }, 'vs-dark', { strict: true });
    const button = check('Status bar button distinct from the status bar text');
    assert.deepEqual([button.detail.measure, 'metric' in button.detail && button.detail.metric, button.detail.minimum], ['difference', 'CIE76', MINIMUMS.buttonDifference]);
    assert.deepEqual([check('Status bar button / status bar').detail.measure, check('Status bar button / status bar').detail.minimum], ['contrast', MINIMUMS.text]);
    // A semantic rule that must be there has 4.5 in the report, but measures nothing
    const parameter = check('Semantic: parameter');
    assert.equal(parameter.check.minimum, 4.5);
    assert.deepEqual(parameter.detail, { area: 'syntax', measure: 'presence', minimum: MINIMUMS.requiredSemantic, selector: 'parameter' });
    assert.deepEqual(check('Required key: testing.iconPassed').detail, { area: 'workbench', measure: 'presence', minimum: MINIMUMS.requiredKey, key: 'testing.iconPassed' });
    const empty = auditWithDetails({ ...loadTheme(join(ROOT, ORACLE, 'themes', 'dark.json')), colors: {} }, 'vs-dark', { strict: true });
    assert.deepEqual(empty.details.checks, [{ area: 'editor', measure: 'presence', minimum: MINIMUMS.editorBackground, key: 'editor.background' }]);
  });

  test('a style has no measure: information, or a rule of strict mode, and the rule that sets it', () => {
    const tokenColors = [{ scope: 'comment', settings: { foreground: '#7F849C' } }, { name: 'Italic', scope: 'comment, markup.italic', settings: { fontStyle: 'italic' } }];
    const { check, detail } = audit({ tokenColors }).check('Style (WCAG 1.4.1): comment in italic');
    assert.deepEqual([check.status, check.information], ['pass', true]);
    assert.ok(detail.measure === 'style');
    assert.deepEqual([detail.scope, detail.rule, detail.minimum.value, detail.minimum.criterion, detail.minimum.policy], ['comment', { index: 1, selector: 'comment', name: 'Italic', file: 0 }, 'italic', '1.4.1', 'information']);
    const strict = audit({ tokenColors }, 'vs-dark', { strict: true });
    assert.equal(strict.check('Style (WCAG 1.4.1): link underlined').detail.minimum.policy, 'strict');
    assert.deepEqual(strict.check('Style (WCAG 1.4.1): deprecated semantic token struck through').detail, { area: 'syntax', measure: 'style', selector: '*.deprecated', minimum: strict.check('Style (WCAG 1.4.1): deprecated semantic token struck through').detail.minimum });
  });

  test('every check has an area, from the part of VS Code that it is about', () => {
    const { audit: result, details } = audit({}, 'hc-light', { strict: false });
    const area = (label: string) => details.checks[result.checks.findIndex((check) => check.label === label)]?.area;
    assert.deepEqual(['Line numbers', 'Token: string', 'Terminal ANSI Blue', 'Debug console: infoForeground', 'modernEditorTab.activeForeground / editor.background',
      'gitDecoration.addedResourceForeground / sideBar.background', 'list.errorForeground / sideBar.background', 'Testing: testing.runAction / editor', 'Agent sessions: input', 'Notebook: text / cell',
      'Merge: handled conflict', 'debugView.exceptionLabelForeground / debugView.exceptionLabelBackground', 'Command center: text', 'foreground (dimmed) / editorGroupHeader.connectedTabsBackground'].map(area),
    ['editor', 'syntax', 'terminal', 'debug', 'workbench', 'git', 'workbench', 'testing', 'chat', 'notebook', 'git', 'debug', 'workbench', 'workbench']);
    assert.ok(details.checks.every((detail) => detail.area.length > 0));
  });
});

test('a pair keeps the rule of each color, the place measured, and its minimum, which is not one of WCAG', () => {
  const { audit: result, details } = audit({
    colors: { 'testing.iconPassed': '#A6E3A180', 'testing.iconFailed': '#F38BA8', 'sideBar.background': '#181825', 'panel.background': '#F38BA8' },
    tokenColors: [{ name: 'Same', scope: ['keyword', 'string'], settings: { foreground: '#CBA6F7' } }, { scope: 'comment', settings: { foreground: '#7F849CB3' } }],
  });
  const find = (pair: string, view: string) => {
    const index = result.distinctions.findIndex((d) => d.pair.join('/') === pair && d.view === view);
    const [distinction, detail] = [result.distinctions[index], details.distinctions[index]];
    assert.ok(distinction && detail, pair);
    return { distinction, detail };
  };
  const same = find('keyword/string', 'normal');
  assert.deepEqual([same.distinction.deltaE2000, same.distinction.model, same.detail.area, same.detail.places], [0, null, 'syntax', ['editor.background']]);
  // One rule here: the same color alone would not say it, as function and number show, which no rule colors
  assert.deepEqual(same.detail.colors.map((c) => c.source.kind === 'token' && c.source.rule), [{ index: 0, selector: 'keyword', name: 'Same', file: 0 }, { index: 0, selector: 'string', name: 'Same', file: 0 }]);
  assert.deepEqual(find('function/number', 'protan').detail.colors.map((c) => c.source.kind), ['fallback', 'fallback']);
  assert.notEqual(find('function/number', 'protan').distinction.model, null);
  assert.equal(find('keyword/comment', 'normal').detail.colors[1].source.kind, 'composed');
  // Measured where the pair is the closest: on the panel, whose color is the one of the failed tests
  const tests = find('test passed/test failed', 'normal').detail;
  assert.deepEqual([tests.area, tests.places], ['testing', ['sideBar.background', 'panel.background', 'editorGutter.background']]);
  const passed = tests.colors[0].source;
  assert.ok(passed.kind === 'composed' && passed.on.source.kind === 'key');
  assert.equal(passed.on.source.key, 'panel.background');
  assert.deepEqual([tests.minimum.value, tests.minimum.policy, tests.minimum.criterion], [MIN_DELTA_E_2000, 'project', undefined]);
  assert.ok(details.achromatopsia.every((detail) => detail.minimum.policy === 'information'));
  assert.equal(details.distinctions.length, result.distinctions.length);
});

test('every step of every color of whole themes gives the next one, in both modes', () => {
  const seen: Seen = new Map();
  const names = new Set<string>();
  const check = (theme: Theme, sources: Parameters<typeof auditWithDetails>[3], uiTheme: UiTheme) => {
    for (const strict of [false, true]) {
      const result = auditWithDetails(theme, uiTheme, { strict }, sources);
      verifyDetails({ theme, uiTheme, strict, ...result, files: sources !== undefined }, seen);
      assert.deepEqual(result.audit, auditTheme(theme, uiTheme, { strict }));
      for (const { minimum } of result.details.checks) for (const [name, known] of Object.entries(MINIMUMS)) if (known === minimum) names.add(name);
    }
  };
  for (const [name, uiTheme] of [['light', 'vs'], ['dark', 'vs-dark'], ['hc-dark', 'hc-black'], ['hc-light', 'hc-light']] as const) {
    const { theme, sources } = loadThemeSources(join(ROOT, ORACLE, 'themes', `${name}.json`));
    check(theme, sources, uiTheme);
    // A theme given to the API without its files has no file in its details, and the same sources otherwise
    check(theme, undefined, uiTheme);
  }
  for (const [variant, uiTheme] of [['light', 'vs'], ['dark', 'vs-dark'], ['hc-dark', 'hc-black'], ['hc-light', 'hc-light']] as const) {
    for (const month of ['01', '07']) {
      const { theme, sources } = loadThemeSources(join(ROOT, 'test', 'data', '365', 'themes', `365-${month}-${variant}-theme.json`));
      check(theme, sources, uiTheme);
    }
  }
  for (const kind of ['key: theme', 'key: default', 'key: derived', 'key: none', 'key: unset', 'key: replaced', 'key: included file', 'token', 'token: no rule', 'semantic', 'fallback: vscode', 'fallback: audit', 'composed', 'terminal', 'dimmed: 50%', 'dimmed: 60%']) {
    assert.ok((seen.get(kind) ?? 0) > 0, `${kind} was not reached`);
  }
  // Every minimum of the list is the one of a check
  assert.deepEqual(Object.keys(MINIMUMS).filter((name) => !names.has(name)), ['editorBackground']);
});

/** Each result of a report with its details, the colors and the minimum compared with the result. */
function aligned(report: Report, details: ReportDetails): void {
  assert.equal(details.themes.length, report.themes.length);
  for (const [i, theme] of report.themes.entries()) {
    const known: ThemeDetails | undefined = details.themes[i];
    assert.ok(known);
    assert.equal(known.audit === undefined, theme.error !== undefined);
    if (!known.audit) continue;
    assert.equal(known.files[0], theme.file);
    assert.deepEqual([known.audit.checks.length, known.audit.distinctions.length, known.audit.achromatopsia.length], [theme.checks?.length, theme.distinctions?.length, theme.achromatopsia?.length]);
    for (const [results, found] of [[theme.checks, known.audit.checks], [theme.distinctions, known.audit.distinctions], [theme.achromatopsia, known.audit.achromatopsia]] as const) {
      results?.forEach((result, j) => {
        const detail = found[j];
        if (detail && 'colors' in detail && result.colors) assert.deepEqual(detail.colors.map((c) => c.color?.toUpperCase()), result.colors);
      });
    }
  }
}

test('the details of a report follow its results through a configuration, with the engine minimum next to the applied one', async () => {
  const config = write('config.json', {
    thresholds: { text: 5.25, nonText: 3.5, deltaE2000: 9 },
    ignore: [{ check: 'Line numbers', reason: 'r' }, { pair: ['keyword', 'function'], view: 'normal', reason: 'r' }],
  });
  for (const strict of [false, true]) {
    const { report, details } = await auditInputsWithDetails([ORACLE], { version: 'test', cwd: ROOT, strict, config });
    aligned(report, details);
    const changed = new Map<string, unknown>();
    for (const [i, theme] of report.themes.entries()) {
      theme.checks?.forEach((check, j) => {
        const detail = details.themes[i]?.audit?.checks[j];
        assert.ok(detail);
        if (detail.measure === 'contrast' && detail.minimum.value !== check.minimum) changed.set(`${String(detail.minimum.value)} -> ${String(check.minimum)}`, true);
        if (check.label === 'Line numbers') {
          assert.equal(check.ignored, 'r');
          assert.ok('colors' in detail);
          const { source } = detail.colors[0];
          assert.ok(source.kind === 'key' && source.key === 'editorLineNumber.foreground');
        }
      });
      assert.equal(theme.distinctions?.filter((d) => d.ignored !== undefined).length, strict ? 0 : 1);
    }
    assert.deepEqual([...changed.keys()].sort(), ['3 -> 3.5', '4.5 -> 5.25']);
  }
});

test('themes with the same name and several inputs keep their own details', async () => {
  const theme = (foreground: string) => ({ colors: { ...BASE, 'editorLineNumber.foreground': foreground }, tokenColors: [{ scope: 'comment', settings: { foreground } }] });
  const manifest = (name: string) => ({
    name, publisher: 'someone', version: '1.2.3',
    contributes: { themes: [{ label: 'Same', uiTheme: 'vs-dark', path: './a.json' }, { label: 'Same', uiTheme: 'vs-dark', path: './b.json' }, { label: 'Broken', uiTheme: 'vs', path: './broken.json' }] },
  });
  const colors = { one: ['#111111', '#222222'], two: ['#333333', '#444444'] };
  for (const [name, [a, b]] of Object.entries(colors)) {
    write(`${name}/package.json`, manifest(name));
    write(`${name}/a.json`, theme(a ?? ''));
    write(`${name}/b.json`, theme(b ?? ''));
    write(`${name}/broken.json`, '{');
  }
  const alone = write('alone.json', { name: 'Same', type: 'dark', ...theme('#555555') });
  const { report, details } = await auditInputsWithDetails(['one', 'two', 'alone.json', 'one'], { version: 'test', cwd: temp });
  aligned(report, details);
  assert.equal(alone, join(temp, 'alone.json'));
  assert.deepEqual(details.inputs, [
    { kind: 'extension folder', name: 'one' }, { kind: 'extension folder', name: 'two' }, { kind: 'theme file', name: 'alone.json' }, { kind: 'extension folder', name: 'one' },
  ]);
  const lineNumbers = details.themes.map((known, i) => {
    const index = report.themes[i]?.checks?.findIndex((check) => check.label === 'Line numbers') ?? -1;
    const detail = known.audit?.checks[index];
    return [report.themes[i]?.label, known.input, known.extension?.name, known.files.join(), detail && 'colors' in detail ? detail.colors[0].color : undefined];
  });
  assert.deepEqual(lineNumbers, [
    ['Same', 0, 'one', 'one/a.json', '#111111'], ['Same', 0, 'one', 'one/b.json', '#222222'], ['Broken', 0, 'one', '', undefined],
    ['Same', 1, 'two', 'two/a.json', '#333333'], ['Same', 1, 'two', 'two/b.json', '#444444'], ['Broken', 1, 'two', '', undefined],
    ['Same', 2, undefined, 'alone.json', '#555555'],
    ['Same', 3, 'one', 'one/a.json', '#111111'], ['Same', 3, 'one', 'one/b.json', '#222222'], ['Broken', 3, 'one', '', undefined],
  ]);
  assert.deepEqual(details.themes[0]?.extension, { publisher: 'someone', name: 'one', version: '1.2.3' });
});

test('the report is the same with and without details, and has none of them', async () => {
  for (const strict of [false, true]) {
    for (const inputs of [[ORACLE], [`${FIXTURES}/extension`], [`${FIXTURES}/variety`, `${ORACLE}/themes/dark.json`]]) {
      const options = { version: 'test', cwd: ROOT, strict };
      const { report } = await auditInputsWithDetails(inputs, { ...options, fingerprint: true });
      assert.equal(JSON.stringify(report), JSON.stringify(await auditInputs(inputs, options)));
      assert.ok(validateReport(report), schemaErrors());
    }
  }
  for (const name of ['auditWithDetails', 'auditInputsWithDetails', 'loadThemeSources', 'extensionIdentity', 'traceStyle', 'ruleFinder', 'MINIMUMS']) assert.ok(!(name in api), name);
});

test('a .vsix gives its SHA-256 on demand, and an extension of Open VSX the version downloaded, without temporary paths', async () => {
  const vsix = zip(EXTENSION);
  const file = join(temp, 'golden.vsix');
  writeFileSync(file, vsix);
  const sha256 = createHash('sha256').update(readFileSync(file)).digest('hex');
  const plain = await auditInputsWithDetails(['golden.vsix'], { version: 'test', cwd: temp });
  assert.deepEqual(plain.details.inputs, [{ kind: 'vsix', name: 'golden.vsix' }]);
  const fetcher = (url: string) => Promise.resolve(url.endsWith('/latest.vsix') ? new Response(new Uint8Array(vsix)) : url.endsWith('/latest.sha256') ? new Response(sha256)
    : Response.json({ version: '4.5.6', downloadable: true, files: { download: 'https://example.test/latest.vsix', sha256: 'https://example.test/latest.sha256' } }));
  const { report, details } = await auditInputsWithDetails(['golden.vsix', 'open-vsx:someone.theme'], { version: 'test', cwd: temp, fingerprint: true, fetcher });
  aligned(report, details);
  assert.deepEqual(details.inputs, [{ kind: 'vsix', name: 'golden.vsix', sha256 }, { kind: 'open-vsx', name: 'open-vsx:someone.theme@4.5.6', sha256 }]);
  assert.ok(!JSON.stringify(details).includes('vscode-theme-audit-'), 'a temporary path is in the details');
  assert.ok(details.themes.every((theme) => theme.files.every((name) => /^(golden\.vsix|open-vsx:someone\.theme@4\.5\.6)\/extension\//.test(name))));
});
