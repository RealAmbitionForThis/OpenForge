import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import '../setup.js';
import { appendRule, parseExistingRules, isDuplicate, removeRule, clearAllRules } from '../../lib/learning/store.js';

let tmp;
let contextPath;

beforeEach(() => {
  tmp = path.join(os.tmpdir(), 'openforge-learn-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(path.join(tmp, '.forge'), { recursive: true });
  contextPath = path.join(tmp, '.forge', 'context.md');
});

afterEach(() => {
  try { rmSync(tmp, { recursive: true, force: true }); } catch {}
});

describe('appendRule', () => {
  it('returns no-context-md when .forge/context.md does not exist', () => {
    const result = appendRule('Use createServiceLogger, never console.log', tmp);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('no-context-md');
  });

  it('creates the Learned Rules section if missing', () => {
    writeFileSync(contextPath, '# Project notes\n\nSome existing content.\n');
    const result = appendRule('Use createServiceLogger, never console.log', tmp);
    expect(result.ok).toBe(true);
    const content = readFileSync(contextPath, 'utf-8');
    expect(content).toMatch(/## Learned Rules/);
    expect(content).toMatch(/- Use createServiceLogger, never console\.log/);
  });

  it('appends under existing Learned Rules section', () => {
    writeFileSync(contextPath, '# Project\n\n## Learned Rules\n- Existing rule\n');
    appendRule('Always use Zod for input validation', tmp);
    const rules = parseExistingRules(tmp);
    expect(rules).toContain('Always use Zod for input validation');
    expect(rules).toContain('Existing rule');
  });

  it('refuses to add a duplicate rule', () => {
    writeFileSync(contextPath, '# Project\n\n## Learned Rules\n- Use createServiceLogger, never console.log\n');
    const result = appendRule('Use createServiceLogger, never console.log', tmp);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('duplicate');
  });
});

describe('isDuplicate', () => {
  it('catches semantically similar rules', () => {
    const existing = ['Use createServiceLogger, never console.log'];
    expect(isDuplicate('Never use console.log, use createServiceLogger', existing)).toBe(true);
    expect(isDuplicate('use createServiceLogger never console log', existing)).toBe(true);
  });

  it('allows genuinely different rules through', () => {
    const existing = ['Use createServiceLogger, never console.log'];
    expect(isDuplicate('Always wrap fs writes in atomicWrite', existing)).toBe(false);
    expect(isDuplicate('Never import from src/legacy', existing)).toBe(false);
  });

  it('catches exact equality', () => {
    expect(isDuplicate('foo bar baz', ['foo bar baz'])).toBe(true);
  });
});

describe('removeRule + clearAllRules', () => {
  it('removes a single rule and leaves others intact', () => {
    writeFileSync(contextPath, '# Project\n\n## Learned Rules\n- Rule A\n- Rule B\n- Rule C\n');
    expect(removeRule('Rule B', tmp)).toBe(true);
    const remaining = parseExistingRules(tmp);
    expect(remaining).toEqual(expect.arrayContaining(['Rule A', 'Rule C']));
    expect(remaining).not.toContain('Rule B');
  });

  it('clearAllRules wipes the section but keeps the rest of the file', () => {
    writeFileSync(contextPath, '# Project\n\n## Notes\n- Stuff\n\n## Learned Rules\n- A\n- B\n');
    clearAllRules(tmp);
    const after = readFileSync(contextPath, 'utf-8');
    expect(after).toMatch(/## Notes/);
    expect(parseExistingRules(tmp)).toEqual([]);
  });

  it('returns false when removing from missing context.md (no crash)', () => {
    expect(removeRule('anything', tmp)).toBe(false);
    expect(clearAllRules(tmp)).toBe(false);
  });
});
