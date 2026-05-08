import { describe, it, expect } from 'vitest';
import path from 'node:path';
import os from 'node:os';
import { resolveSafe, isInsideRoot, PathEscapeError } from '../../lib/tools/jail.js';

const ROOT = path.resolve(os.tmpdir(), 'openforge-jail-test');

describe('jail.resolveSafe', () => {
  it('accepts a relative path inside root', () => {
    const r = resolveSafe(ROOT, 'src/server.js');
    expect(r).toBe(path.join(ROOT, 'src', 'server.js'));
  });

  it('rejects ../ escape attempts', () => {
    expect(() => resolveSafe(ROOT, '../../etc/passwd')).toThrow(PathEscapeError);
  });

  it('rejects absolute paths outside root', () => {
    const outside = process.platform === 'win32' ? 'C:\\Windows\\System32\\drivers\\etc\\hosts' : '/etc/passwd';
    expect(() => resolveSafe(ROOT, outside)).toThrow(PathEscapeError);
  });

  it('rejects UNC paths on Windows-style strings', () => {
    expect(() => resolveSafe(ROOT, '\\\\?\\C:\\Windows\\System32')).toThrow(PathEscapeError);
    expect(() => resolveSafe(ROOT, '\\\\server\\share\\file')).toThrow(PathEscapeError);
  });

  it('rejects empty string', () => {
    expect(() => resolveSafe(ROOT, '')).toThrow(PathEscapeError);
  });

  it('accepts the root directory itself', () => {
    expect(isInsideRoot(ROOT, ROOT)).toBe(true);
  });

  it('accepts deep nested paths inside root', () => {
    const r = resolveSafe(ROOT, 'a/b/c/d/e/f.js');
    expect(r.startsWith(ROOT + path.sep)).toBe(true);
  });
});
