import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './setup.js';
import { RealLLMClient, getClient, parseLLMResponse, MockLLMClient, resetClients } from '../src/index.js';

describe('getClient', () => {
  it('returns MockLLMClient when OPENFORGE_TEST_MODE=true', () => {
    process.env.OPENFORGE_TEST_MODE = 'true';
    resetClients();
    const client = getClient({});
    expect(client).toBeInstanceOf(MockLLMClient);
  });

  it('returns RealLLMClient when OPENFORGE_TEST_MODE is not "true"', () => {
    const original = process.env.OPENFORGE_TEST_MODE;
    process.env.OPENFORGE_TEST_MODE = 'false';
    resetClients();
    const client = getClient({ endpoint: 'http://localhost:9999/v1' });
    expect(client).toBeInstanceOf(RealLLMClient);
    process.env.OPENFORGE_TEST_MODE = original;
    resetClients();
  });
});

describe('parseLLMResponse', () => {
  it('extracts content + reasoning_content + tool_calls (qwen profile)', () => {
    const data = {
      choices: [
        {
          message: {
            content: '{"ok":true}',
            reasoning_content: 'I thought about this carefully.',
            tool_calls: [{ id: 'tc1', type: 'function', function: { name: 'x', arguments: '{}' } }],
          },
          finish_reason: 'stop',
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    };
    const qwenProfile = { thinking: { supported: true, format: 'qwen' } };
    const r = parseLLMResponse(data, qwenProfile);
    expect(r.content).toBe('{"ok":true}');
    expect(r.thinking).toBe('I thought about this carefully.');
    expect(r.toolCalls).toHaveLength(1);
    expect(r.usage.total_tokens).toBe(15);
  });

  it('extracts gemma thinking from channel tags (default profile)', () => {
    const data = {
      choices: [
        {
          message: {
            content: '<|channel>thought\nI reasoned here.<channel|>\n{"ok":true}',
          },
          finish_reason: 'stop',
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    };
    const r = parseLLMResponse(data);
    expect(r.content).toBe('{"ok":true}');
    expect(r.thinking).toBe('I reasoned here.');
  });

  it('throws on empty choices', () => {
    expect(() => parseLLMResponse({ choices: [] })).toThrow(/Empty LLM response/);
  });
});

describe('RealLLMClient request body', () => {
  let originalFetch;
  let captured;

  beforeEach(() => {
    process.env.OPENFORGE_TEST_MODE = 'false';
    captured = null;
    originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (url, init) => {
      captured = { url, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({
        choices: [{ message: { content: '{}', reasoning_content: null }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.OPENFORGE_TEST_MODE = 'true';
    resetClients();
  });

  it('uses gemma fallback: thinking-on sampling params, no chat_template_kwargs', async () => {
    const client = new RealLLMClient({});
    await client.chat([{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }], {
      agent: { template: { name: 'critic' } }, thinking: true,
    });
    expect(captured.body.temperature).toBe(0.6);
    expect(captured.body.top_p).toBe(0.95);
    expect(captured.body.presence_penalty).toBe(0);
    expect(captured.body.chat_template_kwargs).toBeUndefined();
    expect(captured.body.messages[0].content).toMatch(/^<\|think\|>\n/);
  });

  it('gemma fallback does not append /think soft-switch', async () => {
    const client = new RealLLMClient({});
    await client.chat([{ role: 'user', content: 'hi' }], {
      agent: { template: { name: 'critic' } }, thinking: true,
    });
    expect(captured.body.messages[captured.body.messages.length - 1].content).not.toContain('/think');
  });

  it('gemma fallback does not append /no_think soft-switch', async () => {
    const client = new RealLLMClient({});
    await client.chat([{ role: 'user', content: 'hi' }], {
      agent: { template: { name: 'summarizer' } }, thinking: false,
    });
    expect(captured.body.messages[captured.body.messages.length - 1].content).not.toContain('/no_think');
  });

  it('gemma fallback no-thinking: sampling has presence_penalty 0.0', async () => {
    const client = new RealLLMClient({});
    await client.chat([{ role: 'user', content: 'hi' }], {
      agent: { template: { name: 'summarizer' } }, thinking: false,
    });
    expect(captured.body.temperature).toBe(0.7);
    expect(captured.body.top_p).toBe(0.8);
    expect(captured.body.presence_penalty).toBe(0.0);
    expect(captured.body.chat_template_kwargs).toBeUndefined();
  });

  it('respects template overrides for sampling params', async () => {
    const client = new RealLLMClient({});
    await client.chat([{ role: 'user', content: 'hi' }], {
      agent: { template: { name: 'coder', presence_penalty: 0.0 } }, thinking: false,
    });
    expect(captured.body.presence_penalty).toBe(0.0);
  });

  it('retries on network error and succeeds on second attempt', async () => {
    let calls = 0;
    globalThis.fetch = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('network down');
      return new Response(JSON.stringify({
        choices: [{ message: { content: '{}' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }), { status: 200 });
    });
    const client = new RealLLMClient({ retries: 3, retry_backoff_ms: 1 });
    const r = await client.chat([{ role: 'user', content: 'hi' }], {
      agent: { template: { name: 'planner' } }, thinking: true,
    });
    expect(calls).toBe(2);
    expect(r.content).toBe('{}');
  });
});
