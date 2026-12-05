// What VS Code showed for code samples: the files of scripts/vscode-inspect.ts.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { UiTheme } from '../src/theme.ts';

export interface RecordedStyle { foreground: string; bold: boolean; italic: boolean; underline: boolean; strikethrough: boolean }
export interface RecordedToken {
  file: string;
  line: number;
  column: number;
  text: string;
  language: string;
  scopes: string[];
  semantic?: { type: string; modifiers: string[] };
  foreground: string;
  shown: RecordedStyle;
}
export interface RecordedTheme {
  id: string;
  version: string;
  label: string;
  path: string;
  uiTheme: UiTheme;
  /** How many places were read. `tokens` has each distinct token once. */
  places: number;
  tokens: RecordedToken[];
  /** With `--places`, every place of each file: its line, column and text, and the position of its token in `tokens`. */
  files?: Record<string, [number, number, string, number][]>;
}
/** A file of scripts/vscode-inspect.ts. */
export interface Recording { vscode: { version: string; commit: string; platform: string }; themes: RecordedTheme[] }

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));
export const CONTEXT_RECORD = path('data/vscode-contexts.json');
export const CONTEXT_SAMPLES = path('data/inspect/contexts');

export const readRecording = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Recording;
