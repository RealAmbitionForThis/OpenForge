import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolveSafe } from './jail.js';
import { isBinary } from '../platform.js';

const MAX_FILE_SIZE = 100 * 1024;

export function readFile({ path: relPath, projectRoot }) {
  const abs = resolveSafe(projectRoot, relPath);
  if (!existsSync(abs)) throw new Error(`File not found: ${relPath}`);
  if (statSync(abs).isDirectory()) throw new Error(`Path is a directory: ${relPath}`);
  if (isBinary(abs)) throw new Error(`Cannot read binary file: ${relPath}`);

  const stats = statSync(abs);
  let raw = readFileSync(abs, 'utf-8');
  let truncated = false;
  if (stats.size > MAX_FILE_SIZE) {
    const lines = raw.split('\n');
    raw = lines.slice(0, 500).join('\n');
    truncated = true;
  }
  const lines = raw.split('\n');
  const numbered = lines.map((line, i) => `${String(i + 1).padStart(4, ' ')} | ${line}`).join('\n');
  return truncated
    ? `${numbered}\n\n[TRUNCATED at 500 lines / 100KB. Original size: ${stats.size} bytes]`
    : numbered;
}

export const readFileSchema = {
  type: 'function',
  function: {
    name: 'read_file',
    description: 'Read the contents of a file relative to the project root. Returns line-numbered text. Refuses binary or files outside the project root.',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Path relative to project root (or absolute inside root).' } },
      required: ['path'],
    },
  },
};
