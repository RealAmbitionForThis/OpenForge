import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './setup.js';
import { RealLLMClient, parseLLMResponse, FALLBACK_PROFILE, resolveProfile, resetClients, getClient, MockLLMClient, stripThinkingFromHistory, summarizeThinking } from '../src/index.js';

const QWEN = {
  display_name: 'Qwen3.6',
  gguf: 'qwen-test',
  context_size: 32768,
  max_tokens: 8192,
  thinking: {
    supported: true,
    format: 'qwen',
    enable_param: 'chat_template_kwargs',
    enable_value: { enable_thinking: true },
    disable_value: { enable_thinking: false },
    soft_switch: true,
    strip_from_history: true,
  },
  sampling: {
    thinking: { temperature: 0.6, top_p: 0.95, top_k: 20, presence_penalty: 0.0 },
    no_thinking: { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5 },
  },
  tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
  timeout: 5000,
  retries: 1,
};

const DEEPSEEK = {
  display_name: 'DeepSeek-R1',
  gguf: 'deepseek-test',
  context_size: 32768,
  max_tokens: 16384,
  thinking: {
    supported: true,
    format: 'deepseek',
    enable_param: 'chat_template_kwargs',
    enable_value: { enable_thinking: true },
    disable_value: { enable_thinking: false },
    soft_switch: false,
    strip_from_history: true,
  },
  sampling: {
    thinking: { temperature: 0.6, top_p: 0.95, top_k: 50 },
    no_thinking: { temperature: 0.7, top_p: 0.9, top_k: 50 },
  },
  tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
  timeout: 5000,
  retries: 1,
};

const GENERIC = {
  display_name: 'Generic',
  gguf: 'generic-test',
  context_size: 8192,
  max_tokens: 2048,
  thinking: { supported: true, format: 'generic', soft_switch: false, strip_from_history: true },
  sampling: { thinking: { temperature: 0.7 }, no_thinking: { temperature: 0.7 } },
  tools: { supported: false },
  timeout: 5000,
  retries: 1,
};

const GEMMA = {
  display_name: 'Gemma Opus',
  gguf: 'gemma-test',
  context_size: 65536,
  max_tokens: 32768,
  thinking: { supported: true, format: 'gemma', strip_from_history: true },
  sampling: {
    thinking: { temperature: 0.6, top_p: 0.95, top_k: 20, presence_penalty: 0.0 },
    no_thinking: { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 0.0 },
  },
  tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
  timeout: 5000,
  retries: 1,
};

const NO_THINKING_NO_TOOLS = {
  display_name: 'Plain',
  gguf: 'plain-test',
  context_size: 4096,
  max_tokens: 1024,
  thinking: { supported: false, format: 'none' },
  sampling: { thinking: { temperature: 0.7 }, no_thinking: { temperature: 0.7 } },
  tools: { supported: false },
  timeout: 5000,
  retries: 1,
};

function configWith(profileName, profile) {
  return {
    llm: { endpoint: 'http://localhost:9999/v1' },
    models: { active: profileName, profiles: { [profileName]: profile } },
  };
}

describe('resolveProfile()', () => {
  it('returns the active profile when it exists', () => {
    const cfg = configWith('qwen', QWEN);
    expect(resolveProfile(cfg)).toBe(QWEN);
  });

  it('falls back to first profile when active is unknown', () => {
    const cfg = { models: { active: 'nonexistent', profiles: { qwen: QWEN } } };
    expect(resolveProfile(cfg)).toBe(QWEN);
  });

  it('returns FALLBACK_PROFILE when no profiles configured', () => {
    expect(resolveProfile({})).toBe(FALLBACK_PROFILE);
    expect(resolveProfile({ models: {} })).toBe(FALLBACK_PROFILE);
    expect(resolveProfile({ models: { profiles: {} } })).toBe(FALLBACK_PROFILE);
  });

  it('switching active changes returned profile', () => {
    const cfg = { models: { active: 'qwen', profiles: { qwen: QWEN, deepseek: DEEPSEEK } } };
    expect(resolveProfile(cfg)).toBe(QWEN);
    cfg.models.active = 'deepseek';
    expect(resolveProfile(cfg)).toBe(DEEPSEEK);
  });
});

describe('parseLLMResponse() per thinking format', () => {
  const data = {
    choices: [
      {
        message: {
          content: '{"ok":true}',
          reasoning_content: 'I thought carefully.',
          tool_calls: [],
        },
        finish_reason: 'stop',
      },
    ],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  };

  it('qwen format pulls reasoning_content into thinking', () => {
    const r = parseLLMResponse(data, QWEN);
    expect(r.thinking).toBe('I thought carefully.');
    expect(r.content).toBe('{"ok":true}');
  });

  it('deepseek format also uses reasoning_content', () => {
    const r = parseLLMResponse(data, DEEPSEEK);
    expect(r.thinking).toBe('I thought carefully.');
  });

  it('generic format strips <think> tags from content', () => {
    const generic = {
      choices: [{ message: { content: '<think>some reasoning</think>{"ok":true}' }, finish_reason: 'stop' }],
      usage: { total_tokens: 10 },
    };
    const r = parseLLMResponse(generic, GENERIC);
    expect(r.thinking).toBe('some reasoning');
    expect(r.content).toBe('{"ok":true}');
  });

  it('gemma format extracts <|channel>thought tags from content', () => {
    const gemma = {
      choices: [{ message: { content: '<|channel>thought\nreasoning here\n<channel|>{"ok":true}' }, finish_reason: 'stop' }],
      usage: { total_tokens: 10 },
    };
    const r = parseLLMResponse(gemma, GEMMA);
    expect(r.thinking).toBe('reasoning here');
    expect(r.content).toBe('{"ok":true}');
  });

  it('gemma format strips empty thinking blocks', () => {
    const gemma = {
      choices: [{ message: { content: '<|channel>thought\n<channel|>{"ok":true}' }, finish_reason: 'stop' }],
      usage: { total_tokens: 10 },
    };
    const r = parseLLMResponse(gemma, GEMMA);
    expect(r.thinking).toBeNull();
    expect(r.content).toBe('{"ok":true}');
  });

  it('gemma format with no thinking block returns null thinking', () => {
    const gemma = {
      choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }],
      usage: { total_tokens: 10 },
    };
    const r = parseLLMResponse(gemma, GEMMA);
    expect(r.thinking).toBeNull();
    expect(r.content).toBe('{"ok":true}');
  });

  it('none format ignores thinking entirely', () => {
    const r = parseLLMResponse(data, NO_THINKING_NO_TOOLS);
    expect(r.thinking).toBeNull();
  });

  it('throws with descriptive message on empty choices', () => {
    expect(() => parseLLMResponse({ choices: [] }, QWEN)).toThrow(/Empty LLM response/);
  });
});

describe('RealLLMClient profile-driven request body', () => {
  let originalFetch;
  let captured;

  beforeEach(() => {
    process.env.OPENFORGE_TEST_MODE = 'false';
    captured = null;
    originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (url, init) => {
      captured = { url, body: JSON.parse(init.body) };
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{}', reasoning_content: null }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.OPENFORGE_TEST_MODE = 'true';
    resetClients();
  });

  it('uses the active profile gguf as the model field', async () => {
    const client = new RealLLMClient(configWith('qwen', QWEN));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'critic' } }, thinking: true });
    expect(captured.body.model).toBe('qwen-test');
  });

  it('sends profile.thinking.enable_value when thinking is true', async () => {
    const client = new RealLLMClient(configWith('qwen', QWEN));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'critic' } }, thinking: true });
    expect(captured.body.chat_template_kwargs).toEqual({ enable_thinking: true });
  });

  it('sends profile.thinking.disable_value when thinking is false', async () => {
    const client = new RealLLMClient(configWith('qwen', QWEN));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'summarizer' } }, thinking: false });
    expect(captured.body.chat_template_kwargs).toEqual({ enable_thinking: false });
  });

  it('omits tools when profile.tools.supported is false', async () => {
    const client = new RealLLMClient(configWith('plain', NO_THINKING_NO_TOOLS));
    await client.chat([{ role: 'user', content: 'hi' }], {
      agent: { template: { name: 'critic' } }, thinking: false,
      tools: [{ type: 'function', function: { name: 'noop' } }],
    });
    expect(captured.body.tools).toBeUndefined();
    expect(captured.body.tool_choice).toBeUndefined();
  });

  it('forces presence_penalty to override value when tools attached', async () => {
    const client = new RealLLMClient(configWith('qwen', QWEN));
    await client.chat([{ role: 'user', content: 'hi' }], {
      agent: { template: { name: 'coder' } }, thinking: false,
      tools: [{ type: 'function', function: { name: 'read_file' } }],
    });
    expect(captured.body.presence_penalty).toBe(0.0);
    expect(captured.body.tools).toBeDefined();
  });

  it('does not append /think when profile.soft_switch is false', async () => {
    const client = new RealLLMClient(configWith('deepseek', DEEPSEEK));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'critic' } }, thinking: true });
    const lastUser = captured.body.messages[captured.body.messages.length - 1];
    expect(lastUser.content).not.toContain('/think');
  });

  it('appends /think when profile.soft_switch is true', async () => {
    const client = new RealLLMClient(configWith('qwen', QWEN));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'critic' } }, thinking: true });
    const lastUser = captured.body.messages[captured.body.messages.length - 1];
    expect(lastUser.content).toContain('/think');
  });

  it('uses profile sampling for thinking mode', async () => {
    const client = new RealLLMClient(configWith('qwen', QWEN));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'critic' } }, thinking: true });
    expect(captured.body.temperature).toBe(0.6);
    expect(captured.body.top_p).toBe(0.95);
  });

  it('uses profile sampling for no-thinking mode', async () => {
    const client = new RealLLMClient(configWith('qwen', QWEN));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'summarizer' } }, thinking: false });
    expect(captured.body.temperature).toBe(0.7);
    expect(captured.body.top_p).toBe(0.8);
  });

  it('template overrides win over profile sampling', async () => {
    const client = new RealLLMClient(configWith('qwen', QWEN));
    await client.chat([{ role: 'user', content: 'hi' }], {
      agent: { template: { name: 'critic', temperature: 0.1 } }, thinking: true,
    });
    expect(captured.body.temperature).toBe(0.1);
  });
});

describe('getClient cache invalidation on profile switch', () => {
  beforeEach(() => {
    process.env.OPENFORGE_TEST_MODE = 'false';
    resetClients();
  });
  afterEach(() => {
    process.env.OPENFORGE_TEST_MODE = 'true';
    resetClients();
  });

  it('returns a new client when models.active changes', () => {
    const cfg1 = configWith('qwen', QWEN);
    const cfg2 = configWith('deepseek', DEEPSEEK);
    const client1 = getClient(cfg1);
    const client2 = getClient(cfg2);
    expect(client1).not.toBe(client2);
    expect(client1.profile.gguf).toBe('qwen-test');
    expect(client2.profile.gguf).toBe('deepseek-test');
  });

  it('returns the same client when profile name is unchanged', () => {
    const cfg = configWith('qwen', QWEN);
    const a = getClient(cfg);
    const b = getClient(cfg);
    expect(a).toBe(b);
  });
});

describe('Gemma profile request body', () => {
  let originalFetch;
  let captured;

  beforeEach(() => {
    process.env.OPENFORGE_TEST_MODE = 'false';
    captured = null;
    originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (url, init) => {
      captured = { url, body: JSON.parse(init.body) };
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{}', reasoning_content: null }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.OPENFORGE_TEST_MODE = 'true';
    resetClients();
  });

  it('gemma does NOT send chat_template_kwargs', async () => {
    const client = new RealLLMClient(configWith('gemma', GEMMA));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'critic' } }, thinking: true });
    expect(captured.body.chat_template_kwargs).toBeUndefined();
  });

  it('gemma prepends <|think|> to system message when thinking is on', async () => {
    const client = new RealLLMClient(configWith('gemma', GEMMA));
    await client.chat(
      [{ role: 'system', content: 'You are a helper.' }, { role: 'user', content: 'hi' }],
      { agent: { template: { name: 'critic' } }, thinking: true },
    );
    expect(captured.body.messages[0].content).toMatch(/^<\|think\|>\n/);
  });

  it('gemma does NOT prepend <|think|> when thinking is off', async () => {
    const client = new RealLLMClient(configWith('gemma', GEMMA));
    await client.chat(
      [{ role: 'system', content: 'You are a helper.' }, { role: 'user', content: 'hi' }],
      { agent: { template: { name: 'critic' } }, thinking: false },
    );
    expect(captured.body.messages[0].content).not.toContain('<|think|>');
  });

  it('gemma does not append /think soft-switch', async () => {
    const client = new RealLLMClient(configWith('gemma', GEMMA));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'critic' } }, thinking: true });
    const lastUser = captured.body.messages[captured.body.messages.length - 1];
    expect(lastUser.content).not.toContain('/think');
  });

  it('sends cache_prompt: true in request body', async () => {
    const client = new RealLLMClient(configWith('gemma', GEMMA));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'critic' } } });
    expect(captured.body.cache_prompt).toBe(true);
  });

  it('gemma sampling has presence_penalty 0.0 for both modes', async () => {
    const client = new RealLLMClient(configWith('gemma', GEMMA));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'critic' } }, thinking: true });
    expect(captured.body.presence_penalty).toBe(0.0);

    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'summarizer' } }, thinking: false });
    expect(captured.body.presence_penalty).toBe(0.0);
  });

  it('qwen still sends cache_prompt: true', async () => {
    const client = new RealLLMClient(configWith('qwen', QWEN));
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'critic' } } });
    expect(captured.body.cache_prompt).toBe(true);
  });
});

describe('stripThinkingFromHistory', () => {
  it('strips <think> tags from assistant messages', () => {
    const msgs = [
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '<think>reasoning</think>answer' },
    ];
    const result = stripThinkingFromHistory(msgs);
    expect(result[1].content).toBe('answer');
  });

  it('strips gemma <|channel>thought tags from assistant messages', () => {
    const msgs = [
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '<|channel>thought\nreasoning here\n<channel|>answer' },
    ];
    const result = stripThinkingFromHistory(msgs);
    expect(result[1].content).toBe('answer');
  });

  it('strips both tag formats in the same message', () => {
    const msgs = [
      { role: 'assistant', content: '<think>a</think><|channel>thought\nb\n<channel|>answer' },
    ];
    const result = stripThinkingFromHistory(msgs);
    expect(result[0].content).toBe('answer');
  });

  it('leaves non-assistant messages untouched', () => {
    const msgs = [{ role: 'user', content: '<think>not stripped</think>' }];
    const result = stripThinkingFromHistory(msgs);
    expect(result[0].content).toBe('<think>not stripped</think>');
  });

  it('returns original message object when no tags present', () => {
    const msgs = [{ role: 'assistant', content: 'clean' }];
    const result = stripThinkingFromHistory(msgs);
    expect(result[0]).toBe(msgs[0]);
  });
});

describe('summarizeThinking', () => {
  it('returns null for empty input', () => {
    expect(summarizeThinking(null)).toBeNull();
    expect(summarizeThinking('')).toBeNull();
    expect(summarizeThinking('   ')).toBeNull();
  });

  it('returns short thinking content unchanged', () => {
    expect(summarizeThinking('step 1: check the file')).toBe('step 1: check the file');
  });

  it('truncates thinking that exceeds maxLen', () => {
    const long = 'x'.repeat(1000);
    const result = summarizeThinking(long, 100);
    expect(result.length).toBeLessThan(130);
    expect(result).toContain('[…reasoning truncated]');
  });

  it('respects custom maxLen', () => {
    const text = 'a'.repeat(50);
    expect(summarizeThinking(text, 30)).toContain('[…reasoning truncated]');
    expect(summarizeThinking(text, 100)).toBe(text);
  });
});
