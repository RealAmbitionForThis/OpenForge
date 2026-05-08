import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { listDir } from '../../lib/tools/list-dir.js';

let root;
beforeEach(() => {
  root = path.join(os.tmpdir(), 'openforge-listdir-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(path.join(root, 'src', 'sub'), { recursive: true });
  writeFileSync(path.join(root, 'a.js'), 'x');
  writeFileSync(path.join(root, 'src', 'b.js'), 'y');
  writeFileSync(path.join(root, 'src', 'sub', 'c.js'), 'z');
  mkdirSync(path.join(root, 'node_modules'), { recursive: true });
  writeFileSync(path.join(root, 'node_modules', 'should-skip.js'), '');
});
afterEach(() => { try { rmSync(root, { recursive: true, force: true }); } catch {} });

describe('listDir', () => {
  it('lists files and directories with depth 1', () => {
    const r = listDir({ projectRoot: root, depth: 1 });
    const names = r.map((n) => n.name);
    expect(names).toContain('a.js');
    expect(names).toContain('src');
    expect(names).not.toContain('node_modules');
  });

  it('respects depth', () => {
    const r = listDir({ projectRoot: root, depth: 1 });
    const src = r.find((n) => n.name === 'src');
    expect(src?.children).toBeUndefined();
  });

  it('recurses with deeper depth', () => {
    const r = listDir({ projectRoot: root, depth: 3 });
    const src = r.find((n) => n.name === 'src');
    expect(src?.children?.length).toBeGreaterThan(0);
    const sub = src.children.find((n) => n.name === 'sub');
    expect(sub?.children?.length).toBeGreaterThan(0);
  });
});
