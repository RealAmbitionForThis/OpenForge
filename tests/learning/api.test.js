// Direct tests of /api/rules — exercises GET, DELETE, POST(cleanup).
// We don't spin Next.js; we import the route module and call its handlers
// like a unit test. project-root is overridden to a tmpdir.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import '../setup.js';

let tmp;

beforeEach(async () => {
  tmp = path.join(os.tmpdir(), 'openforge-rules-api-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(path.join(tmp, '.forge'), { recursive: true });
  writeFileSync(path.join(tmp, '.forge', 'context.md'), '# Notes\n\n## Learned Rules\n- Rule one.\n- Rule two.\n');
  // Override project-root for the duration of the test.
  const projectRootMod = await import('../../lib/project-root.js');
  vi.spyOn(projectRootMod, 'getProjectRoot').mockReturnValue(tmp);
});
afterEach(() => {
  vi.restoreAllMocks();
  try { rmSync(tmp, { recursive: true, force: true }); } catch {}
});

describe('GET /api/rules', () => {
  it('returns the existing rules and overflow flag', async () => {
    const { GET } = await import('../../app/api/rules/route.js');
    const res = await GET();
    const json = await res.json();
    expect(json.rules).toEqual(expect.arrayContaining(['Rule one.', 'Rule two.']));
    expect(json.softCap).toBeGreaterThan(0);
    expect(json.overflow).toBe(false);
  });
});

describe('DELETE /api/rules', () => {
  it('removes a single rule', async () => {
    const { DELETE } = await import('../../app/api/rules/route.js');
    const req = new Request('http://localhost/api/rules', {
      method: 'DELETE',
      body: JSON.stringify({ rule: 'Rule one.' }),
    });
    const res = await DELETE(req);
    const json = await res.json();
    expect(json.ok).toBe(true);
    const after = readFileSync(path.join(tmp, '.forge', 'context.md'), 'utf-8');
    expect(after).not.toContain('Rule one.');
    expect(after).toContain('Rule two.');
  });

  it('clears all rules with { all: true }', async () => {
    const { DELETE } = await import('../../app/api/rules/route.js');
    const req = new Request('http://localhost/api/rules', {
      method: 'DELETE',
      body: JSON.stringify({ all: true }),
    });
    const res = await DELETE(req);
    const json = await res.json();
    expect(json.ok).toBe(true);
    const after = readFileSync(path.join(tmp, '.forge', 'context.md'), 'utf-8');
    expect(after).not.toContain('Rule one.');
    expect(after).not.toContain('Rule two.');
  });

  it('400s when no rule, all, or dismissPending given', async () => {
    const { DELETE } = await import('../../app/api/rules/route.js');
    const req = new Request('http://localhost/api/rules', {
      method: 'DELETE',
      body: JSON.stringify({}),
    });
    const res = await DELETE(req);
    expect(res.status).toBe(400);
  });
});
