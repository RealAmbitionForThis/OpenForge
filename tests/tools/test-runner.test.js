import { describe, it, expect } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { detectTestFramework } from '../../lib/tools/test-runner.js';

function tmpRoot() {
  const root = path.join(os.tmpdir(), 'openforge-trun-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(root, { recursive: true });
  return root;
}

describe('detectTestFramework', () => {
  it('detects vitest from devDependencies', () => {
    const root = tmpRoot();
    try {
      writeFileSync(path.join(root, 'package.json'), JSON.stringify({ devDependencies: { vitest: '^3.0.0' } }));
      const r = detectTestFramework(root);
      expect(r.framework).toBe('vitest');
      expect(r.command).toMatch(/vitest run/);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  it('falls back to npm test script', () => {
    const root = tmpRoot();
    try {
      writeFileSync(path.join(root, 'package.json'), JSON.stringify({ scripts: { test: 'echo nope' } }));
      const r = detectTestFramework(root);
      expect(r.framework).toBe('custom');
      expect(r.command).toBe('npm test');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  it('returns none when nothing found', () => {
    const root = tmpRoot();
    try {
      const r = detectTestFramework(root);
      expect(r.framework).toBe('none');
      expect(r.command).toBeNull();
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
});
