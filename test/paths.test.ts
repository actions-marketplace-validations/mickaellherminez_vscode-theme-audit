// The paths of the maintainer review (src/paths.ts), as macOS, Linux and Windows write them, on every system.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { baseName, insideOrName, withoutFolders } from '../src/paths.ts';

test('a path inside what was audited keeps its folders, and any other one its last name', () => {
  for (const [path, folder, expected] of [
    ['/Users/jo/theme/themes/dark.json', '/Users/jo/theme', 'themes/dark.json'], ['/Users/jo/other/dark.json', '/Users/jo/theme', 'dark.json'],
    ['/Users/jo/theme-two/dark.json', '/Users/jo/theme', 'dark.json'], ['C:\\Users\\jo\\theme\\themes\\dark.json', 'C:\\Users\\jo\\theme', 'themes/dark.json'],
    ['D:/work/client/dark.json', 'C:\\Users\\jo\\theme', 'dark.json'], ['\\\\server\\share\\client\\dark.json', 'C:\\x', 'dark.json'],
    ['../../client/dark.json', 'theme', 'dark.json'], ['themes/dark.json', undefined, 'themes/dark.json'], ['../theme/themes/dark.json', '../theme', 'themes/dark.json'],
  ] as const) assert.equal(insideOrName(path, folder), expected, path);
  assert.deepEqual(['/a/b/c.vsix', 'C:\\a\\c d.vsix', 'c.vsix', '/a/b/'].map(baseName), ['c.vsix', 'c d.vsix', 'c.vsix', 'b']);
});

test('a message loses the folders of the computer, on every system', () => {
  const cases: [string, string, string[], string][] = [
    // The temporary folder of a .vsix, twice, as Node.js gives it
    ["/var/folders/x1/T/vscode-theme-audit-ab/0/themes/none.json: cannot be read (ENOENT: no such file or directory, open '/var/folders/x1/T/vscode-theme-audit-ab/0/themes/none.json')", '/var/folders/x1/T/vscode-theme-audit-ab/0', [],
      "themes/none.json: cannot be read (ENOENT: no such file or directory, open 'themes/none.json')"],
    ["C:\\Users\\RUNNER~1\\Temp\\audit-ab\\0\\themes\\none.json: cannot be read (ENOENT: no such file or directory, open 'C:\\Users\\RUNNER~1\\Temp\\audit-ab\\0\\themes\\none.json')", 'C:\\Users\\RUNNER~1\\Temp\\audit-ab\\0',
      ['C:\\Users\\RUNNER~1\\Temp\\audit-ab\\0\\themes\\none.json'], "themes/none.json: cannot be read (ENOENT: no such file or directory, open 'themes/none.json')"],
    // An included file outside what was audited, in the home folder, on another disk or on a server
    ['/Users/jo/client-x/base.json: VS Code cannot parse this JSON: InvalidSymbol at 1:3', '/Users/jo/theme', [], 'base.json: VS Code cannot parse this JSON: InvalidSymbol at 1:3'],
    ['D:\\client x\\base.json: VS Code cannot parse this JSON', 'C:\\theme', [], 'base.json: VS Code cannot parse this JSON'],
    ["includes itself (\\\\server\\client\\a.json -> \\\\server\\client\\b.json -> \\\\server\\client\\a.json)", 'C:\\theme', [], 'includes itself (a.json -> b.json -> a.json)'],
    ['includes itself (/Users/jo/theme/a.json -> /Users/jo/theme/themes/b.json)', '/Users/jo/theme', [], 'includes itself (a.json -> themes/b.json)'],
    // The names of folders can have what ends a path in a message: a known path is replaced exactly
    ["/Users/jo/O'Neil (client)/base.json: cannot be read (EACCES: permission denied, open '/Users/jo/O'Neil (client)/base.json')", '/Users/jo/theme', ["/Users/jo/O'Neil (client)/base.json"],
      "base.json: cannot be read (EACCES: permission denied, open 'base.json')"],
    // A path that leaves the folder where the command runs
    ['../../client/x.json: "a" is not a hexadecimal color ("blue"): VS Code shows #FF0000', '', [], 'x.json: "a" is not a hexadecimal color ("blue"): VS Code shows #FF0000'],
  ];
  for (const [message, folder, files, expected] of cases) assert.equal(withoutFolders(message, folder, files), expected);
});

test('what is not a path of the computer does not change', () => {
  for (const message of [
    'the pair function / keyword (normal) of the theme "Dark / Light" matches nothing: fix its name or remove it', 'VS Code cannot parse this JSON: ValueExpected at 5:1, CloseBraceExpected at 5:1',
    'themes/dark.json: "button.background" is not a hexadecimal color ("blue"): VS Code shows #FF0000', 'the check "Find: text / current match" passes: the exception can be removed',
    'see https://example.com/a/b', 'a theme named <b>Dark</b>', 'TextMate theme files (.tmTheme) are not supported yet', 'editor.foreground / editor.background 4.5:1',
  ]) assert.equal(withoutFolders(message, '/Users/jo/theme'), message);
});
