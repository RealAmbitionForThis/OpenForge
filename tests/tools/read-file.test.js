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

  it('reads from offset with correct line numbers', () => {
    const content = Array.from({ length: 20 }, (_, i) => `line${i + 1}`).join('\n');
    writeFileSync(path.join(root, 'b.js'), content);
    const out = readFile({ path: 'b.js', projectRoot: root, offset: 5, lines: 3 });
    expect(out).toMatch(/\s+5 \| line5/);
    expect(out).toMatch(/\s+6 \| line6/);
    expect(out).toMatch(/\s+7 \| line7/);
    expect(out).not.toMatch(/\s+4 \|/);
    expect(out).not.toMatch(/\s+8 \|/);
    expect(out).toMatch(/Lines 5-7 of 20/);
  });

  it('reads from offset to end when lines not specified', () => {
    const content = Array.from({ length: 10 }, (_, i) => `line${i + 1}`).join('\n');
    writeFileSync(path.join(root, 'c.js'), content);
    const out = readFile({ path: 'c.js', projectRoot: root, offset: 8 });
    expect(out).toMatch(/\s+8 \| line8/);
    expect(out).toMatch(/\s+10 \| line10/);
    expect(out).toMatch(/Lines 8-10 of 10/);
  });

  it('returns whole file when no offset/lines specified (backward compat)', () => {
    writeFileSync(path.join(root, 'd.js'), 'a\nb\nc\n');
    const out = readFile({ path: 'd.js', projectRoot: root });
    expect(out).toMatch(/\s+1 \| a/);
    expect(out).toMatch(/\s+3 \| c/);
    expect(out).not.toMatch(/Lines/);
    expect(out).not.toMatch(/TRUNCATED/);
  });
});
