import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolveSafe } from './jail.js';
import { isBinary } from '../platform.js';

const MAX_FILE_SIZE = 100 * 1024;

export function readFile({ path: relPath, projectRoot, offset, lines: lineCount }) {
  const abs = resolveSafe(projectRoot, relPath);
  if (!existsSync(abs)) throw new Error(`File not found: ${relPath}`);
  if (statSync(abs).isDirectory()) throw new Error(`Path is a directory: ${relPath}`);
  if (isBinary(abs)) throw new Error(`Cannot read binary file: ${relPath}`);

  const stats = statSync(abs);
  let raw = readFileSync(abs, 'utf-8');
  const allLines = raw.split('\n');
  const totalLineCount = allLines.length;

  let selectedLines;
  let truncated = false;

  if (offset != null && offset >= 1) {
    const start = offset - 1;
    const end = lineCount != null ? start + lineCount : allLines.length;
    selectedLines = allLines.slice(start, end);
    if (selectedLines.length > 500) {
      selectedLines = selectedLines.slice(0, 500);
      truncated = true;
    }
  } else if (stats.size > MAX_FILE_SIZE) {
    selectedLines = allLines.slice(0, 500);
    truncated = true;
  } else {
    selectedLines = allLines;
  }

  const startLine = (offset != null && offset >= 1) ? offset : 1;
  const numbered = selectedLines
    .map((line, i) => `${String(startLine + i).padStart(4, ' ')} | ${line}`)
    .join('\n');

  if (truncated) {
    return `${numbered}\n\n[TRUNCATED at 500 lines. Total: ${totalLineCount} lines, ${stats.size} bytes]`;
  }
  if (offset != null && offset >= 1) {
    return `${numbered}\n\n[Lines ${startLine}-${startLine + selectedLines.length - 1} of ${totalLineCount}]`;
  }
  return numbered;
}

export const readFileSchema = {
  type: 'function',
  function: {
    name: 'read_file',
    description: 'Read the contents of a file relative to the project root. Returns line-numbered text. Refuses binary or files outside the project root.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Path relative to project root (or absolute inside root).' },
        offset: { type: 'integer', description: 'Start reading from this line number (1-indexed). Omit to read from the beginning.' },
        lines: { type: 'integer', description: 'Number of lines to read from offset. Omit to read to end of file.' },
      },
      required: ['path'],
    },
  },
};
