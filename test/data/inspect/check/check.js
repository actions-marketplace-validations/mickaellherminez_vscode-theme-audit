// Small store for the settings of a page
import { report } from './log.js';

const KEY = 'settings';
const defaults = { theme: 'dark', size: 14, beta: false };
let listeners = [];

/** Reads the settings that were saved. */
export function load(storage = localStorage) {
  const saved = storage.getItem(KEY);
  if (saved === null) return { ...defaults };
  try {
    return { ...defaults, ...JSON.parse(saved) };
  } catch (error) {
    report(`cannot read ${KEY}`, error.message);
    throw new Error("bad settings");
  }
}

class Emitter {
  static total = 0;
  emit(name, ...values) {
    for (const listener of listeners) listener.call(null, name, values);
  }
}

class Settings extends Emitter {
  #values = load();
  read(name) { return this.#values[name]; }

  write(name, value) {
    if (!(name in defaults) || typeof value === 'undefined') return false;
    this.#values[name] = value;
    this.emit(name, value); // tells the page
    return true;
  }

  static create() { return new Settings(); }
}

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

async function save(settings) {
  const body = JSON.stringify(settings);
  const response = await fetch('/api/settings', { method: 'PUT', body: body });
  while (!response.ok) break;
}

const settings = Settings.create();
listeners.push((name) => { if (name !== 'beta') save(settings); });
do {
  settings.write('size', clamp(settings.read('size') + 0x10, 8, 72));
} while (settings.read('size') < 0b11);
var count = Number.parseInt('12px', 10);
switch (count) {
  case 12: delete defaults.beta; break;
  default: count = -1.5;
}
