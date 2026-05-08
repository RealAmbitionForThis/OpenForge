import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { bash } from '../../lib/tools/bash.js';

let root;
beforeEach(() => {
  root = path.join(os.tmpdir(), 'openforge-bash-mon-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(root, { recursive: true });
});
afterEach(() => { try { rmSync(root, { recursive: true, force: true }); } catch {} });

describe('bash monitoring', () => {
  it('bash command timeout: spawned process killed on timeout', async () => {
    const r = await bash({
      command: 'node -e "setTimeout(() => {}, 30000)"',
      projectRoot: root,
      timeout: 600,
    });
    expect(r.ok).toBe(false);
    expect(r.timedOut).toBe(true);
  }, 10000);
});
