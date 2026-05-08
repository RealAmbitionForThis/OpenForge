import { describe, it, expect } from 'vitest';
import './setup.js';
import { MockLLMClient } from '../src/index.js';

describe('MockLLMClient', () => {
  it('returns the planner mock for an agent named planner', async () => {
    const mock = new MockLLMClient();
    const result = await mock.chat([], { agent: { template: { name: 'planner' } } });
    const parsed = JSON.parse(result.content);
    expect(parsed.steps).toHaveLength(3);
    expect(parsed.affectedSubsystems).toContain('orders');
  });

  it('returns coder, coder_followup, coder_done in sequence on three calls (T5)', async () => {
    const mock = new MockLLMClient();
    const r1 = await mock.chat([], { agent: { template: { name: 'coder' } } });
    expect(r1.content).toBeNull();
    expect(r1.toolCalls[0].function.name).toBe('read_file');

    const r2 = await mock.chat([], { agent: { template: { name: 'coder' } } });
    expect(r2.content).toBeNull();
    expect(r2.toolCalls[0].function.name).toBe('write_file');

    const r3 = await mock.chat([], { agent: { template: { name: 'coder' } } });
    expect(r3.toolCalls).toHaveLength(0);
    expect(r3.content).toMatch(/Created Order model/);
  });

  it('triggers invalid_json failure on the scheduled call number', async () => {
    const mock = new MockLLMClient({
      failureSchedule: [{ callNumber: 2, type: 'invalid_json' }],
    });
    await mock.chat([], { agent: { template: { name: 'critic' } } });
    const r2 = await mock.chat([], { agent: { template: { name: 'critic' } } });
    expect(r2.content).toMatch(/invalid json here/);
  });

  it('triggers network_error failure', async () => {
    const mock = new MockLLMClient({
      failureSchedule: [{ callNumber: 1, type: 'network_error' }],
    });
    await expect(mock.chat([], { agent: { template: { name: 'critic' } } })).rejects.toThrow(/ECONNREFUSED/);
  });

  it('streams tokens to onToken when stream:true', async () => {
    const mock = new MockLLMClient();
    const tokens = [];
    await mock.chat([], {
      agent: { template: { name: 'summarizer' } },
      stream: true,
      onToken: (tok, source) => tokens.push({ tok, source }),
    });
    const reconstructed = tokens.filter((t) => t.source === 'content').map((t) => t.tok).join('');
    expect(reconstructed).toMatch(/Phase complete/);
  });

  it('streams thinking tokens separately from content', async () => {
    const mock = new MockLLMClient();
    const sources = [];
    await mock.chat([], {
      agent: { template: { name: 'critic' } }, thinking: true,
      stream: true,
      onToken: (_, source) => sources.push(source),
    });
    expect(sources).toContain('thinking');
    expect(sources).toContain('content');
  });

  it('reset() zeros agentCallCounts', async () => {
    const mock = new MockLLMClient();
    await mock.chat([], { agent: { template: { name: 'coder' } } });
    expect(mock.agentCallCounts['__global__::coder']).toBe(1);
    mock.reset();
    expect(mock.agentCallCounts).toEqual({});
    expect(mock.callCount).toBe(0);
  });

  it('coder counter is per-sessionId — different sessions get fresh tool sequences', async () => {
    const mock = new MockLLMClient();
    const r1a = await mock.chat([], { agent: { template: { name: 'coder' } }, sessionId: 'A' });
    const r2a = await mock.chat([], { agent: { template: { name: 'coder' } }, sessionId: 'A' });
    const r3a = await mock.chat([], { agent: { template: { name: 'coder' } }, sessionId: 'A' });
    expect(r1a.toolCalls[0].function.name).toBe('read_file');
    expect(r2a.toolCalls[0].function.name).toBe('write_file');
    expect(r3a.toolCalls).toHaveLength(0);

    // New session = fresh sequence (this was the smoke-test bug)
    const r1b = await mock.chat([], { agent: { template: { name: 'coder' } }, sessionId: 'B' });
    expect(r1b.toolCalls[0].function.name).toBe('read_file');
  });

  it('resetAgentSession(sid, name) clears per-(session, agent) counter only', async () => {
    const mock = new MockLLMClient();
    await mock.chat([], { agent: { template: { name: 'coder' } }, sessionId: 'A' });
    await mock.chat([], { agent: { template: { name: 'coder' } }, sessionId: 'B' });
    mock.resetAgentSession('A', 'coder');
    expect(mock.agentCallCounts['A::coder']).toBeUndefined();
    expect(mock.agentCallCounts['B::coder']).toBe(1);
    // Next call to A starts fresh
    const next = await mock.chat([], { agent: { template: { name: 'coder' } }, sessionId: 'A' });
    expect(next.toolCalls[0].function.name).toBe('read_file');
  });

  it('returns usage info on every call', async () => {
    const mock = new MockLLMClient();
    const r = await mock.chat([{ role: 'user', content: 'hello' }], {
      agent: { template: { name: 'summarizer' } },
    });
    expect(r.usage.total_tokens).toBeGreaterThan(0);
  });
});
