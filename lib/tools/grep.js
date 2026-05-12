import fg from 'fast-glob';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { resolveSafe } from './jail.js';
import { isBinary } from '../platform.js';
import { getIncludeDirs } from '../project-root.js';

const DEFAULT_IGNORE = ['**/node_modules/**', '**/.git/**', '**/.next/**', '**/.forge/**', '**/dist/**', '**/build/**', '**/coverage/**'];
const MAX_RESULTS = 200;

export function grep({ pattern, dir = '.', projectRoot, glob = '**/*', flags = 'i', ignore = [], sessionState = null }) {
  const root = resolveSafe(projectRoot, dir);
  const re = new RegExp(pattern, flags);

  // When the caller didn't pin a subdir AND a whitelist is configured, search
  // ONLY the whitelisted subdirs. Explicit `dir` wins (resolveSafe already
  // verified it lives inside the whitelist).
  const includeDirs = (() => { try { return getIncludeDirs(); } catch { return []; } })();
  const cwds = (dir === '.' || dir === '') && includeDirs.length > 0
    ? includeDirs.map((d) => path.resolve(projectRoot, d))
    : [root];

  const files = [];
  for (const cwd of cwds) {
    files.push(...fg.sync(glob, {
      cwd,
      ignore: [...DEFAULT_IGNORE, ...ignore],
      absolute: true,
      dot: false,
      followSymbolicLinks: false,
    }));
  }

  const results = [];
  for (const file of files) {
    if (results.length >= MAX_RESULTS) break;
    if (isBinary(file)) continue;
    let content;
    try { content = readFileSync(file, 'utf-8'); } catch { continue; }
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (re.test(lines[i])) {
        results.push({
          file: file.replace(projectRoot + (file.includes('\\') ? '\\' : '/'), ''),
          line: i + 1,
          text: lines[i].slice(0, 200),
        });
        if (results.length >= MAX_RESULTS) break;
      }
      re.lastIndex = 0;
    }
  }
  if (sessionState?.fileMap) {
    for (const match of results) {
      const entry = sessionState.fileMap[match.file];
      if (entry?.functions) {
        const fn = entry.functions.find(f =>
          f.line && f.endLine && match.line >= f.line && match.line <= f.endLine
        );
        if (fn) match.inFunction = fn.name;
      }
    }
  }

  return { matches: results, truncated: results.length >= MAX_RESULTS };
}

export const grepSchema = {
  type: 'function',
  function: {
    name: 'grep',
    description: 'Search for a regex pattern across files. Respects gitignore-like default ignores.',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'Regex pattern.' },
        dir: { type: 'string', description: 'Subdirectory to search (default: project root).' },
        glob: { type: 'string', description: 'Glob filter (default: **/*).' },
        flags: { type: 'string', description: 'Regex flags (default: i).' },
      },
      required: ['pattern'],
    },
  },
};
