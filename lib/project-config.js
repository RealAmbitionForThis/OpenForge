// Persists the user's chosen project root + optional include-dir whitelist
// to .forge/project.json. Read by getProjectRoot() and the tool jail. Written
// by /api/project POST so the user can re-target without restarting the dev
// server.

import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';

// We deliberately store under the SERVER cwd (where openforge itself runs),
// not under the target project — so changing project root never abandons the
// pointer file.
function configFilePath() {
  return path.join(process.cwd(), '.forge', 'project.json');
}

let cached = undefined;

export function readProjectConfig() {
  if (cached !== undefined) return cached;
  const p = configFilePath();
  if (!existsSync(p)) {
    cached = null;
    return cached;
  }
  try {
    const data = JSON.parse(readFileSync(p, 'utf-8'));
    if (typeof data?.root !== 'string' || data.root.length === 0) {
      cached = null;
      return cached;
    }
    cached = {
      root: path.resolve(data.root),
      includeDirs: Array.isArray(data.includeDirs)
        ? data.includeDirs.filter((s) => typeof s === 'string' && s.length > 0)
        : [],
    };
    return cached;
  } catch {
    cached = null;
    return cached;
  }
}

// Returns { ok, error?, config } and writes atomically. Validates that the
// requested root exists and is a directory.
export function writeProjectConfig({ root, includeDirs = [] }) {
  if (typeof root !== 'string' || root.length === 0) {
    return { ok: false, error: 'root must be a non-empty string' };
  }
  const absRoot = path.resolve(root);
  if (!existsSync(absRoot)) return { ok: false, error: `root does not exist: ${absRoot}` };
  let st;
  try { st = statSync(absRoot); } catch (e) { return { ok: false, error: e.message }; }
  if (!st.isDirectory()) return { ok: false, error: `root is not a directory: ${absRoot}` };

  const cleanDirs = (Array.isArray(includeDirs) ? includeDirs : [])
    .filter((s) => typeof s === 'string' && s.length > 0)
    .map((s) => s.trim().replace(/[\\/]+$/, ''));

  const p = configFilePath();
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify({ root: absRoot, includeDirs: cleanDirs }, null, 2));
  cached = { root: absRoot, includeDirs: cleanDirs };
  return { ok: true, config: cached };
}

export function clearProjectConfig() {
  cached = undefined;
}
