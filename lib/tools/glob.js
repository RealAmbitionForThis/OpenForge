import fg from 'fast-glob';
import path from 'node:path';
import { resolveSafe } from './jail.js';
import { getIncludeDirs } from '../project-root.js';

const DEFAULT_IGNORE = ['**/node_modules/**', '**/.git/**', '**/.next/**', '**/.forge/**', '**/dist/**', '**/build/**'];

export function glob({ pattern = '**/*', cwd = '.', projectRoot, ignore = [] }) {
  const root = resolveSafe(projectRoot, cwd);
  const includeDirs = (() => { try { return getIncludeDirs(); } catch { return []; } })();
  const cwds = (cwd === '.' || cwd === '') && includeDirs.length > 0
    ? includeDirs.map((d) => path.resolve(projectRoot, d))
    : [root];

  const matches = [];
  for (const c of cwds) {
    matches.push(...fg.sync(pattern, {
      cwd: c,
      ignore: [...DEFAULT_IGNORE, ...ignore],
      dot: false,
      followSymbolicLinks: false,
    }));
  }
  return { matches };
}

export const globSchema = {
  type: 'function',
  function: {
    name: 'glob',
    description: 'Find files matching a glob pattern under the project root.',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'Glob pattern (default: **/*).' },
        cwd: { type: 'string', description: 'Starting directory (default: project root).' },
      },
      required: ['pattern'],
    },
  },
};
