import path from 'node:path';
import { getIncludeDirs } from '../project-root.js';

export class PathEscapeError extends Error {
  constructor(message, requested, root) {
    super(message);
    this.name = 'PathEscapeError';
    this.requested = requested;
    this.root = root;
  }
}

export function resolveSafe(projectRoot, requestedPath) {
  if (typeof requestedPath !== 'string' || requestedPath.length === 0) {
    throw new PathEscapeError('Path must be a non-empty string', requestedPath, projectRoot);
  }
  if (/^\\\\\?\\/.test(requestedPath) || /^\\\\[^\\]+\\/.test(requestedPath)) {
    throw new PathEscapeError('UNC and \\\\?\\ paths are rejected', requestedPath, projectRoot);
  }
  let absolute;
  if (path.isAbsolute(requestedPath)) {
    absolute = path.resolve(requestedPath);
  } else {
    absolute = path.resolve(projectRoot, requestedPath);
  }
  if (!isInsideRoot(absolute, projectRoot)) {
    throw new PathEscapeError('Path escapes project root', requestedPath, projectRoot);
  }
  // Whitelist: when set, the path must live in a whitelisted subdir OR
  // directly in the project root (so `package.json`, `README.md`, etc. stay
  // readable for context).
  const includeDirs = safeReadIncludeDirs();
  if (includeDirs.length > 0) {
    const root = path.resolve(projectRoot);
    const isAtRoot = absolute === root || path.dirname(absolute) === root;
    const inWhitelist = includeDirs.some((d) => isInsideRoot(absolute, path.resolve(projectRoot, d)));
    if (!isAtRoot && !inWhitelist) {
      throw new PathEscapeError(
        `Path is outside the configured working directories (${includeDirs.join(', ')})`,
        requestedPath,
        projectRoot,
      );
    }
  }
  return absolute;
}

function safeReadIncludeDirs() {
  try { return getIncludeDirs(); } catch { return []; }
}

export function isInsideRoot(absolutePath, projectRoot) {
  const root = path.resolve(projectRoot);
  const resolved = path.resolve(absolutePath);
  if (resolved === root) return true;
  return resolved.startsWith(root + path.sep);
}
