import { careful } from './careful.js';
import { fast } from './fast.js';
import { strict } from './strict.js';
import { paranoid } from './paranoid.js';
import { refactor } from './refactor.js';
import { fix } from './fix.js';

const MODES = { careful, fast, strict, paranoid, refactor, fix };

export function getModeRules(name) {
  const mode = MODES[name] || MODES.careful;
  return mode.rules;
}

export function listModes() {
  return Object.keys(MODES);
}

export { MODES };
