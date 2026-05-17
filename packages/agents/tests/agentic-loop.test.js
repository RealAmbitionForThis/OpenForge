import { describe, it, expect } from 'vitest';
import './setup.js';
import { agenticLoop } from '../src/index.js';

class StubClient {
  constructor(script) {
    this.script = [...script];
    this.callCount = 0;
    this.profile = { context_size: 65536, max_tokens: 32768 };
  }
  async chat(messages) {
    this.callCount++;
    const next = this.script.shift();
    return next ?? { content: 'done', toolCalls: [], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
  }
}

describe('agenticLoop', () => {
  it('returns immediately when no tool calls', async () => {
    const client = new StubClient([{ content: 'final', toolCalls: [], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }]);
    const r = await agenticLoop({
      client,
      messages: [{ role: 'user', content: 'hi' }],
      tools: [],
      executeTool: async () => ({ ok: true, result: 'unused' }),
    });
    expect(r.content).toBe('final');
    expect(r.iterations).toBe(1);
  });

  it('executes a tool, feeds the result back, continues', async () => {
    const client = new StubClient([
      { content: null, toolCalls: [{ id: 'tc1', type: 'function', function: { name: 'read_file', arguments: '{"path":"a.js"}' } }] },
      { content: 'after read', toolCalls: [], usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 } },
    ]);
    const calls = [];
    const r = await agenticLoop({
      client,
      messages: [{ role: 'user', content: 'read it' }],
      tools: [],
      executeTool: async ({ name, args }) => { calls.push({ name, args }); return { ok: true, result: 'file contents here' }; },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe('read_file');
    expect(r.content).toBe('after read');
    expect(r.iterations).toBe(2);
  });

  it('detects exact-args loop after 3 identical calls', async () => {
    const sameCall = { id: 'tc', type: 'function', function: { name: 'read_file', arguments: '{"path":"x.js"}' } };
    const client = new StubClient([
      { content: null, toolCalls: [sameCall] },
      { content: null, toolCalls: [sameCall] },
      { content: null, toolCalls: [sameCall] },
    ]);
    const events = [];
    const r = await agenticLoop({
      client,
      messages: [{ role: 'user', content: 'go' }],
      tools: [],
      executeTool: async () => ({ ok: false, error: 'not found' }),
      emit: (e) => events.push(e),
      maxIterations: 10,
    });
    expect(events.find((e) => e.type === 'loop_detected')).toBeTruthy();
    expect(r.loop?.kind).toBe('exact');
  });

  it('emits tool_call_start and tool_call_result events', async () => {
    const client = new StubClient([
      { content: null, toolCalls: [{ id: 'tc1', type: 'function', function: { name: 'glob', arguments: '{"pattern":"**/*.js"}' } }] },
      { content: 'done', toolCalls: [] },
    ]);
    const events = [];
    await agenticLoop({
      client,
      messages: [{ role: 'user', content: 'go' }],
      tools: [],
      executeTool: async () => ({ ok: true, result: { matches: ['a.js'] } }),
      emit: (e) => events.push(e),
    });
    expect(events.find((e) => e.type === 'tool_call_start' && e.name === 'glob')).toBeTruthy();
    expect(events.find((e) => e.type === 'tool_call_result' && e.id === 'tc1')).toBeTruthy();
  });

  it('returns a marker when maxIterations is reached', async () => {
    const repeating = { content: null, toolCalls: [{ id: 'tc-x' + Math.random(), type: 'function', function: { name: 'whatever', arguments: '{"n":' + Math.random() + '}' } }] };
    const client = {
      callCount: 0,
      profile: { context_size: 65536, max_tokens: 32768 },
      async chat() {
        this.callCount++;
        return { content: null, toolCalls: [{ id: 'tc' + this.callCount, type: 'function', function: { name: 'x', arguments: `{"n":${this.callCount}}` } }] };
      },
    };
    const r = await agenticLoop({
      client,
      messages: [{ role: 'user', content: 'go' }],
      tools: [],
      executeTool: async () => ({ ok: true, result: 'r' }),
      maxIterations: 4,
    });
    expect(r.maxedOut).toBe(true);
    expect(r.iterations).toBe(4);
  });

  it('executes multiple read-only calls on different files in parallel', async () => {
    const client = new StubClient([
      {
        content: null,
        toolCalls: [
          { id: 'tc1', type: 'function', function: { name: 'read_file', arguments: '{"path":"a.js"}' } },
          { id: 'tc2', type: 'function', function: { name: 'read_file', arguments: '{"path":"b.js"}' } },
        ],
      },
      { content: 'done', toolCalls: [], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } },
    ]);
    const calls = [];
    await agenticLoop({
      client,
      messages: [{ role: 'user', content: 'go' }],
      tools: [],
      executeTool: async ({ name, args }) => {
        calls.push({ name, args, at: Date.now() });
        return { ok: true, result: 'content' };
      },
    });
    expect(calls).toHaveLength(2);
  });

  it('runs read + write calls sequentially (not parallel)', async () => {
    const client = new StubClient([
      {
        content: null,
        toolCalls: [
          { id: 'tc1', type: 'function', function: { name: 'read_file', arguments: '{"path":"a.js"}' } },
          { id: 'tc2', type: 'function', function: { name: 'write_file', arguments: '{"path":"a.js","content":"x"}' } },
        ],
      },
      { content: 'done', toolCalls: [], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } },
    ]);
    const order = [];
    await agenticLoop({
      client,
      messages: [{ role: 'user', content: 'go' }],
      tools: [],
      executeTool: async ({ name }) => {
        order.push(name);
        return { ok: true, result: 'ok' };
      },
    });
    expect(order).toEqual(['read_file', 'write_file']);
  });

  it('injects warning after 10 consecutive similar calls', async () => {
    let callNum = 0;
    const client = {
      profile: { context_size: 65536, max_tokens: 32768 },
      async chat() {
        callNum++;
        if (callNum <= 11) {
          return {
            content: null,
            toolCalls: [{ id: `tc${callNum}`, type: 'function', function: { name: 'read_file', arguments: `{"path":"same.js","offset":${callNum}}` } }],
          };
        }
        return { content: 'stopped', toolCalls: [], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
      },
    };
    const events = [];
    await agenticLoop({
      client,
      messages: [{ role: 'user', content: 'go' }],
      tools: [],
      executeTool: async () => ({ ok: true, result: 'x' }),
      emit: (e) => events.push(e),
      maxIterations: 15,
    });
    expect(events.find(e => e.type === 'loop_warning' && e.subtype === 'consecutive_similar')).toBeTruthy();
  });

  it('passes tool errors back to LLM as a tool message and loop continues', async () => {
    const client = new StubClient([
      { content: null, toolCalls: [{ id: 'tc1', type: 'function', function: { name: 'read_file', arguments: '{"path":"missing.js"}' } }] },
      { content: 'recovered', toolCalls: [] },
    ]);
    const r = await agenticLoop({
      client,
      messages: [{ role: 'user', content: 'go' }],
      tools: [],
      executeTool: async () => ({ ok: false, error: 'File not found' }),
    });
    expect(r.content).toBe('recovered');
    const toolMsg = r.messages.find((m) => m.role === 'tool');
    expect(toolMsg.content).toMatch(/Error/);
  });
});
