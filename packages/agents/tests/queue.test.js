import { describe, it, expect } from 'vitest';
import './setup.js';
import { AgentQueue, getQueue } from '../src/index.js';

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function waitFor(predicate, { timeout = 2000, interval = 10 } = {}) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (predicate()) return resolve();
      if (Date.now() - start > timeout) return reject(new Error('waitFor timed out'));
      setTimeout(tick, interval);
    };
    tick();
  });
}

describe('AgentQueue', () => {
  it('runs jobs sequentially even when enqueued back-to-back', async () => {
    const q = new AgentQueue();
    const order = [];
    q.enqueue({ agentName: 'a', exec: async () => { await delay(40); order.push('a'); return { usage: { total_tokens: 10 } }; } });
    q.enqueue({ agentName: 'b', exec: async () => { await delay(40); order.push('b'); return { usage: { total_tokens: 5 } }; } });
    q.enqueue({ agentName: 'c', exec: async () => { await delay(40); order.push('c'); return { usage: { total_tokens: 5 } }; } });
    await waitFor(() => order.length === 3);
    expect(order).toEqual(['a', 'b', 'c']);
  });

  it('emits enqueue, start, complete events in order', async () => {
    const q = new AgentQueue();
    const events = [];
    q.on((event) => events.push(event));
    q.enqueue({ agentName: 'a', exec: async () => ({ usage: { total_tokens: 1 } }) });
    await waitFor(() => events.includes('complete'));
    expect(events).toEqual(['enqueue', 'start', 'complete']);
  });

  it('marks failed jobs and continues with the next', async () => {
    const q = new AgentQueue();
    const completedNames = [];
    q.on((event, entry) => {
      if (event === 'complete') completedNames.push(entry.agentName);
    });
    q.enqueue({ agentName: 'broken', exec: async () => { throw new Error('boom'); } });
    q.enqueue({ agentName: 'works', exec: async () => ({ usage: { total_tokens: 2 } }) });
    await waitFor(() => q.history.length === 2);
    expect(q.history[0].status).toBe('failed');
    expect(q.history[1].status).toBe('complete');
    expect(completedNames).toEqual(['works']);
  });

  it('reports correct status from getStatus()', async () => {
    const q = new AgentQueue();
    q.enqueue({ agentName: 'one', exec: async () => ({ usage: { total_tokens: 50 } }) });
    q.enqueue({ agentName: 'two', exec: async () => ({ usage: { total_tokens: 60 } }) });
    await waitFor(() => q.history.length === 2);
    const status = q.getStatus();
    expect(status.completed).toBe(2);
    expect(status.totalTokens).toBe(110);
  });

  it('isolates events by sessionId (anti-leak)', async () => {
    const q = new AgentQueue();
    const sessionA = 'sess-A';
    const sessionB = 'sess-B';
    const aEvents = [];
    const bEvents = [];
    q.onSession(sessionA, (event, entry) => aEvents.push({ event, agent: entry.agentName }));
    q.onSession(sessionB, (event, entry) => bEvents.push({ event, agent: entry.agentName }));
    q.enqueue({ sessionId: sessionA, agentName: 'agentA', exec: async () => ({}) });
    q.enqueue({ sessionId: sessionB, agentName: 'agentB', exec: async () => ({}) });
    await waitFor(() => q.history.length === 2);
    expect(aEvents.every((e) => e.agent === 'agentA')).toBe(true);
    expect(bEvents.every((e) => e.agent === 'agentB')).toBe(true);
    expect(aEvents.find((e) => e.agent === 'agentB')).toBeUndefined();
    expect(bEvents.find((e) => e.agent === 'agentA')).toBeUndefined();
  });

  it('filters getStatus() by sessionId (anti-leak)', async () => {
    const q = new AgentQueue();
    q.enqueue({ sessionId: 'X', agentName: 'agentX', exec: async () => ({ usage: { total_tokens: 100 } }) });
    q.enqueue({ sessionId: 'Y', agentName: 'agentY', exec: async () => ({ usage: { total_tokens: 200 } }) });
    await waitFor(() => q.history.length === 2);
    const statusX = q.getStatus({ sessionId: 'X' });
    const statusY = q.getStatus({ sessionId: 'Y' });
    expect(statusX.totalTokens).toBe(100);
    expect(statusY.totalTokens).toBe(200);
  });

  it('the singleton queue uses globalThis stash (HMR-safe)', () => {
    const q1 = getQueue();
    const q2 = getQueue();
    expect(q1).toBe(q2);
    expect(globalThis.__openforgeQueue).toBe(q1);
  });
});
