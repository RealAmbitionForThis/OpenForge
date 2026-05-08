import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { resolveSafe } from './jail.js';

const DEFAULT_IGNORE = new Set(['node_modules', '.git', '.next', '.forge', 'dist', 'build', 'coverage']);

export function listDir({ path: relPath = '.', projectRoot, depth = 2, ignore = [] }) {
  const root = resolveSafe(projectRoot, relPath);
  const ignoreSet = new Set([...DEFAULT_IGNORE, ...ignore]);
  return walk(root, ignoreSet, depth, 0);
}

function walk(dir, ignoreSet, maxDepth, currentDepth) {
  let entries;
  try { entries = readdirSync(dir); } catch { return null; }
  const result = [];
  for (const name of entries) {
    if (ignoreSet.has(name)) continue;
    if (name.startsWith('.')) continue;
    const full = path.join(dir, name);
    let stats;
    try { stats = statSync(full); } catch { continue; }
    if (stats.isDirectory()) {
      const node = { type: 'dir', name };
      if (currentDepth + 1 < maxDepth) {
        node.children = walk(full, ignoreSet, maxDepth, currentDepth + 1) || [];
      }
      result.push(node);
    } else if (stats.isFile()) {
      result.push({ type: 'file', name, size: stats.size });
    }
  }
  return result;
}

export const listDirSchema = {
  type: 'function',
  function: {
    name: 'list_dir',
    description: 'List directory contents recursively up to a depth limit. Skips dotfiles and common build artifacts.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Subpath relative to project root (default: project root).' },
        depth: { type: 'number', description: 'Recursion depth (default 2).' },
      },
    },
  },
};
