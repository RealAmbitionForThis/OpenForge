import { describe, it, expect, vi } from 'vitest';

// Server-side: makeEmitter ships keepalive comments and data lines through
// the controller. The keepalive interval lives in the route file but the
// emitter contract is what we exercise here.
import { makeEmitter } from '../../lib/sse-emit.js';

describe('SSE emitter keepalive contract', () => {
  it('keepalive emits comment line, emit emits data line', () => {
    const enqueued = [];
    const controller = { enqueue: (chunk) => enqueued.push(new TextDecoder().decode(chunk)), close: vi.fn() };
    const emitter = makeEmitter(controller);
    emitter.keepalive();
    emitter.emit({ type: 'token', content: 'hi' });
    emitter.done();
    expect(enqueued.some((s) => s.startsWith(': keepalive'))).toBe(true);
    expect(enqueued.some((s) => s.startsWith('data: ') && s.includes('"token"'))).toBe(true);
    expect(enqueued.some((s) => s.includes('[DONE]'))).toBe(true);
  });
});

// Browser-side: SSEWatchdog detects no-data > 30s. We validate behavior with
// a short threshold + manual ticks rather than real timers.
import { SSEWatchdog } from '../../lib/sse-client.js';

describe('SSEWatchdog', () => {
  it('fires onDead when no data within deadMs', async () => {
    const onDead = vi.fn();
    const w = new SSEWatchdog(onDead, 50);
    await new Promise((r) => setTimeout(r, 5100));
    expect(onDead).toHaveBeenCalled();
    w.stop();
  }, 10000);

  it('does not fire when receivedData keeps it alive', async () => {
    const onDead = vi.fn();
    const w = new SSEWatchdog(onDead, 50);
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => setTimeout(r, 30));
      w.receivedData();
    }
    expect(onDead).not.toHaveBeenCalled();
    w.stop();
  }, 10000);
});
