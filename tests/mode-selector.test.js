import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { selectCodingMode } from '../lib/phases/classify.js';
import { getMockClient, resetMockClient } from '@openforge/agents';

beforeEach(() => {
  process.env.OPENFORGE_TEST_MODE = 'true';
  resetMockClient();
});
afterEach(() => {
  getMockClient().clearOverrides?.();
});

const config = {
  llm: { endpoint: 'http://x' },
  agents: { custom_templates_dir: '.forge/agents' },
  coding: { mode: 'careful' },
};

describe('JOB 1 — mode-selector', () => {
  it('"fix the crash" → fix mode', async () => {
    getMockClient().setOverride('mode-selector', JSON.stringify({ mode: 'fix', reason: 'Crash report — find root cause + regression test.' }));
    const r = await selectCodingMode('fix the crash in auth.js', null, { config, sessionId: 't1', projectRoot: process.cwd() });
    expect(r.mode).toBe('fix');
    expect(r.fallback).toBe(false);
  });

  it('"refactor billing" → refactor mode', async () => {
    getMockClient().setOverride('mode-selector', JSON.stringify({ mode: 'refactor', reason: 'Reorganize without behavior change.' }));
    const r = await selectCodingMode('refactor the billing service', null, { config, sessionId: 't2', projectRoot: process.cwd() });
    expect(r.mode).toBe('refactor');
  });

  it('"add a log line" → fast or careful', async () => {
    getMockClient().setOverride('mode-selector', JSON.stringify({ mode: 'fast', reason: 'Single-line change with no behavior risk.' }));
    const r = await selectCodingMode('add a log line', null, { config, sessionId: 't3', projectRoot: process.cwd() });
    expect(['fast', 'careful']).toContain(r.mode);
  });

  it('"new payment system" → paranoid or strict', async () => {
    getMockClient().setOverride('mode-selector', JSON.stringify({ mode: 'paranoid', reason: 'Payments + auth — high blast radius.' }));
    const r = await selectCodingMode('implement a new payment system', null, { config, sessionId: 't4', projectRoot: process.cwd() });
    expect(['paranoid', 'strict']).toContain(r.mode);
  });

  it('invalid JSON → falls back to config default', async () => {
    getMockClient().setOverride('mode-selector', 'not json at all');
    const r = await selectCodingMode('do something', null, { config, sessionId: 't5', projectRoot: process.cwd() });
    expect(r.mode).toBe('careful');
    expect(r.fallback).toBe(true);
  });

  it('mode not in valid list → falls back to config default', async () => {
    getMockClient().setOverride('mode-selector', JSON.stringify({ mode: 'turbo', reason: 'made-up mode' }));
    const r = await selectCodingMode('do something', null, { config, sessionId: 't6', projectRoot: process.cwd() });
    expect(r.mode).toBe('careful');
    expect(r.fallback).toBe(true);
  });
});
