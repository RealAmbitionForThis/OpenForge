import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { readFile } from '../../lib/tools/read-file.js';

let root;
beforeEach(() => {
  root = path.join(os.tmpdir(), 'openforge-readfile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(root, { recursive: true });
});
afterEach(() => {
  try { rmSync(root, { recursive: true, force: true }); } catch {}
});

describe('readFile', () => {
  it('returns line-numbered text', () => {
    writeFileSync(path.join(root, 'a.js'), 'line1\nline2\nline3\n');
    const out = readFile({ path: 'a.js', projectRoot: root });
    expect(out).toMatch(/   1 \| line1/);
    expect(out).toMatch(/   3 \| line3/);
  });

  it('throws on missing file', () => {
    expect(() => readFile({ path: 'missing.js', projectRoot: root })).toThrow(/not found/);
  });

  it('throws on directory paths', () => {
    mkdirSync(path.join(root, 'sub'));
    expect(() => readFile({ path: 'sub', projectRoot: root })).toThrow(/directory/);
  });

  it('rejects path-escape', () => {
    expect(() => readFile({ path: '../../etc/passwd', projectRoot: root })).toThrow();
  });

  it('truncates files over 100KB', () => {
    const huge = Array.from({ length: 1000 }, (_, i) => `line${i}: ${'x'.repeat(120)}`).join('\n');
    writeFileSync(path.join(root, 'huge.js'), huge);
    const out = readFile({ path: 'huge.js', projectRoot: root });
    expect(out).toMatch(/TRUNCATED/);
  });
});
