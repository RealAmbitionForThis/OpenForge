import fg from 'fast-glob';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { resolveSafe } from './jail.js';
import { isBinary } from '../platform.js';
import { getIncludeDirs } from '../project-root.js';

const DEFAULT_IGNORE = ['**/node_modules/**', '**/.git/**', '**/.next/**', '**/.forge/**', '**/dist/**', '**/build/**', '**/coverage/**'];
const MAX_RESULTS = 200;
const MAX_CONTEXT = 20;

export function grep({ pattern, dir = '.', projectRoot, glob = '**/*', flags = 'i', ignore = [], before = 0, after = 0, context = 0, sessionState = null }) {
  const root = resolveSafe(projectRoot, dir);
  const re = new RegExp(pattern, flags);
  const B = Math.min(MAX_CONTEXT, Math.max(0, Math.max(Number(before) || 0, Number(context) || 0)));
  const A = Math.min(MAX_CONTEXT, Math.max(0, Math.max(Number(after) || 0, Number(context) || 0)));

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
        const match = {
          file: file.replace(projectRoot + (file.includes('\\') ? '\\' : '/'), ''),
          line: i + 1,
          text: lines[i].slice(0, 200),
        };
        if (B > 0) {
          const start = Math.max(0, i - B);
          match.before = [];
          for (let j = start; j < i; j++) match.before.push({ line: j + 1, text: lines[j].slice(0, 200) });
        }
        if (A > 0) {
          const end = Math.min(lines.length - 1, i + A);
          match.after = [];
          for (let j = i + 1; j <= end; j++) match.after.push({ line: j + 1, text: lines[j].slice(0, 200) });
        }
        results.push(match);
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
        before: { type: 'integer', description: 'Lines of context before each match (like grep -B). Default 0. Max 20.' },
        after: { type: 'integer', description: 'Lines of context after each match (like grep -A). Default 0. Max 20.' },
        context: { type: 'integer', description: 'Shorthand: lines of context on both sides (like grep -C). Default 0. Max 20.' },
      },
      required: ['pattern'],
    },
  },
};
