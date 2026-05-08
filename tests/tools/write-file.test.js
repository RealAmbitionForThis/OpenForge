import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { writeFile } from '../../lib/tools/write-file.js';

let root;
beforeEach(() => {
  root = path.join(os.tmpdir(), 'openforge-writefile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(root, { recursive: true });
});
afterEach(() => {
  try { rmSync(root, { recursive: true, force: true }); } catch {}
});

describe('writeFile', () => {
  it('creates a new file', () => {
    const r = writeFile({ path: 'a.js', content: 'hello', projectRoot: root });
    expect(r.ok).toBe(true);
    expect(readFileSync(path.join(root, 'a.js'), 'utf-8')).toBe('hello');
  });

  it('creates parent directories recursively', () => {
    writeFile({ path: 'deep/nested/dir/file.js', content: 'x', projectRoot: root });
    expect(existsSync(path.join(root, 'deep', 'nested', 'dir', 'file.js'))).toBe(true);
  });

  it('overwrites existing files', () => {
    writeFile({ path: 'a.js', content: 'first', projectRoot: root });
    writeFile({ path: 'a.js', content: 'second', projectRoot: root });
    expect(readFileSync(path.join(root, 'a.js'), 'utf-8')).toBe('second');
  });

  it('rejects path escape', () => {
    expect(() => writeFile({ path: '../escape.js', content: 'x', projectRoot: root })).toThrow();
  });

  it('returns commitSkipped="no-git" when project has no .git directory', () => {
    // File backups were retired in favor of git auto-commit. With no .git
    // dir, write succeeds and reports the skip reason instead of backing up.
    const r = writeFile({ path: 'a.js', content: 'first', projectRoot: root, sessionId: 'sess1' });
    expect(r.ok).toBe(true);
    expect(r.commit).toBeNull();
    expect(r.commitSkipped).toBe('no-git');
    expect(existsSync(path.join(root, '.forge', 'checkpoints', 'sess1', 'file-backups', 'a.js'))).toBe(false);
  });
});
