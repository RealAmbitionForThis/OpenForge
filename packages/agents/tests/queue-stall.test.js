import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AgentQueue } from '../src/index.js';

describe('AgentQueue stall detection + pause', () => {
  let q;
  beforeEach(() => { q = new AgentQueue(); });

  it('agent running for 2x timeout → force-failed, queue continues', async () => {
    const events = [];
    q.on((e, entry) => events.push({ e, agent: entry?.agent || entry?.agentName }));

    // Manually plant a "running" entry as if it had been ticking for ages.
    q.running = {
      id: 'forced',
      agentName: 'stuck-coder',
      sessionId: 's1',
      phase: 'execute',
      status: 'running',
      startedAt: Date.now() - 700000, // 11 minutes ago, > 2x default 300s
      enqueuedAt: Date.now() - 700000,
      completedAt: null,
      result: null,
      error: null,
      tokensUsed: null,
      exec: async () => 'x',
    };
    q.config = { agents: { execution_timeout: 300000 } };
    q._checkStall();
    expect(events.some((e) => e.e === 'stall')).toBe(true);
    expect(q.running).toBe(null);
  });

  it('pause stops processing, resume restarts', async () => {
    const ran = [];
    q.pause('test');
    q.enqueue({
      sessionId: 'a', agentName: 'agent1',
      exec: async () => { ran.push('a'); return 'ok'; },
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(ran.length).toBe(0);
    q.resume();
    await new Promise((r) => setTimeout(r, 30));
    expect(ran.length).toBe(1);
  });
});
