import { describe, it, expect, vi } from 'vitest';
import { LLMHeartbeat } from '../src/index.js';

function mockOk() {
  return vi.fn(async () => ({ ok: true }));
}
function mockFail() {
  return vi.fn(async () => { throw new Error('connection refused'); });
}

describe('LLMHeartbeat', () => {
  it('mock endpoint returns 200 → isUp stays true', async () => {
    const hb = new LLMHeartbeat({ endpoint: 'http://localhost:8080/v1', fetchFn: mockOk(), intervalMs: 60000 });
    const ok = await hb.check();
    expect(ok).toBe(true);
    expect(hb.isUp).toBe(true);
    expect(hb.consecutiveFailures).toBe(0);
  });

  it('mock endpoint returns errors twice → onDown fires', async () => {
    const fetchFn = mockFail();
    const hb = new LLMHeartbeat({ endpoint: 'http://localhost:8080/v1', fetchFn, intervalMs: 60000 });
    const events = [];
    hb.on((e) => events.push(e));
    await hb.check();
    expect(hb.isUp).toBe(true); // 1 failure isn't enough
    await hb.check();
    expect(hb.isUp).toBe(false);
    expect(events.find((e) => e.status === 'down')).toBeTruthy();
  });

  it('mock endpoint recovers → onRecover fires', async () => {
    let calls = 0;
    const fetchFn = vi.fn(async () => {
      calls++;
      if (calls <= 2) throw new Error('down');
      return { ok: true };
    });
    const hb = new LLMHeartbeat({ endpoint: 'http://localhost:8080/v1', fetchFn, intervalMs: 60000 });
    const events = [];
    hb.on((e) => events.push(e));
    await hb.check();
    await hb.check();
    expect(hb.isUp).toBe(false);
    await hb.check();
    expect(hb.isUp).toBe(true);
    expect(events.find((e) => e.status === 'up')).toBeTruthy();
  });
});
