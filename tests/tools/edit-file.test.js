import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { editFile } from '../../lib/tools/edit-file.js';

let root;
beforeEach(() => {
  root = path.join(os.tmpdir(), 'openforge-editfile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(root, { recursive: true });
});
afterEach(() => { try { rmSync(root, { recursive: true, force: true }); } catch {} });

describe('editFile', () => {
  it('replaces a unique exact match and returns a diff', () => {
    writeFileSync(path.join(root, 'a.js'), 'foo\nbar\nbaz\n');
    const r = editFile({ path: 'a.js', oldText: 'bar', newText: 'BAR', projectRoot: root });
    expect(r.ok).toBe(true);
    expect(readFileSync(path.join(root, 'a.js'), 'utf-8')).toBe('foo\nBAR\nbaz\n');
    expect(r.diff).toMatch(/-bar/);
    expect(r.diff).toMatch(/\+BAR/);
  });

  it('throws when oldText not found', () => {
    writeFileSync(path.join(root, 'a.js'), 'foo\nbar\n');
    expect(() => editFile({ path: 'a.js', oldText: 'missing', newText: 'x', projectRoot: root })).toThrow(/not found/);
  });

  it('throws when oldText appears multiple times', () => {
    writeFileSync(path.join(root, 'a.js'), 'dup\ndup\ndup\n');
    expect(() => editFile({ path: 'a.js', oldText: 'dup', newText: 'unique', projectRoot: root })).toThrow(/3 times/);
  });

  it('normalizes line endings for matching', () => {
    writeFileSync(path.join(root, 'a.js'), 'line1\r\nline2\r\nline3\r\n');
    const r = editFile({ path: 'a.js', oldText: 'line2', newText: 'L2', projectRoot: root });
    expect(r.ok).toBe(true);
  });

  it('rejects path escape', () => {
    expect(() => editFile({ path: '../bad.js', oldText: 'x', newText: 'y', projectRoot: root })).toThrow();
  });

  it('shows closest match hint when oldText not found', () => {
    writeFileSync(path.join(root, 'a.js'), 'function hello() {\n  return "world";\n}\n');
    try {
      editFile({ path: 'a.js', oldText: 'function hello() {\n  return "earth";\n}', newText: 'x', projectRoot: root });
      expect.unreachable();
    } catch (err) {
      expect(err.message).toMatch(/Closest match at line 1/);
      expect(err.message).toMatch(/function hello/);
    }
  });

  it('shows no-similar-text hint when nothing matches', () => {
    writeFileSync(path.join(root, 'a.js'), 'foo\nbar\nbaz\n');
    try {
      editFile({ path: 'a.js', oldText: 'completely_unrelated_text_xyz', newText: 'x', projectRoot: root });
      expect.unreachable();
    } catch (err) {
      expect(err.message).toMatch(/No similar text found/);
    }
  });
});
