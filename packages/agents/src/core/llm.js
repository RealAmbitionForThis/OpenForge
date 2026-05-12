import { createLogger } from './log.js';
import { getMockClient } from './llm-mock.js';
import { parseSSEStream } from './llm-stream.js';
import { defaultConfig } from '../../../../lib/config/defaults.js';

const log = createLogger('llm');

const isTestMode = () => process.env.OPENFORGE_TEST_MODE === 'true';

// Embedded fallback profile — mirrors the gemma-opus settings from
// lib/config/defaults.js so behavior matches when the caller passes only the
// `llm` subset of the config (no models.profiles).
const FALLBACK_PROFILE = Object.freeze({
  display_name: 'Gemma 4 26B-A4B Opus v2',
  gguf: 'gemma-4-26b-a4b-opus-v2',
  local_path: 'D:\\models\\gemma-4-26B-A4B-it-Claude-Opus-Distill-v2-Q5_K_M.gguf',
  context_size: 65536,
  max_tokens: 32768,
  thinking: {
    supported: true,
    format: 'gemma',
    strip_from_history: true,
  },
  sampling: {
    thinking: { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
    no_thinking: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0.0, presence_penalty: 0.0 },
  },
  tools: { supported: true, format: 'openai', presence_penalty_override: 0.0 },
  dry: {
    multiplier: 0.8, base: 1.75, allowed_length: 2,
    penalty_last_n: -1, sequence_breakers: ["\n", ":", "\"", "*", "}", "{"],
  },
  loopDetector: {
    enabled: true, checkInterval: 50, windowSize: 2000,
    patternMinLength: 100, patternMaxLength: 500, threshold: 3,
  },
  timeout: defaultConfig.llm.timeout,
  retries: 3,
});

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Required for Qwen3.6, DeepSeek-R1, and Gemma 4 — all wrap reasoning in
// model-specific tags and degrade if old reasoning blocks remain in history.
export function stripThinkingFromHistory(messages) {
  return messages.map((m) => {
    if (m.role !== 'assistant' || typeof m.content !== 'string') return m;
    const stripped = m.content
      .replace(/<think>[\s\S]*?<\/think>/g, '')
      .replace(/<\|channel>thought\n[\s\S]*?<channel\|>/g, '')
      .trim();
    if (stripped === m.content) return m;
    return { ...m, content: stripped };
  });
}

// Instead of dropping thinking entirely between turns, summarize it as plain
// text so the next agent/phase retains reasoning context without the raw
// tokens that trigger cyclical reasoning loops.
export function summarizeThinking(thinking, maxLen = 800) {
  if (!thinking || !thinking.trim()) return null;
  const trimmed = thinking.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return trimmed.slice(0, maxLen) + '\n[…reasoning truncated]';
}

// Soft-switch fallback for llama.cpp issue #20409: chat_template_kwargs is
// ignored on some shells. Appending /think or /no_think to the last user
// message is the always-works backup that Qwen models honor directly.
function appendThinkingSwitch(messages, thinking) {
  if (!Array.isArray(messages) || messages.length === 0) return messages;
  const lastIdx = messages.length - 1;
  const last = messages[lastIdx];
  if (!last || last.role !== 'user' || typeof last.content !== 'string') return messages;
  const switchTag = thinking ? '/think' : '/no_think';
  if (last.content.endsWith(switchTag)) return messages;
  const next = [...messages];
  next[lastIdx] = { ...last, content: `${last.content}\n${switchTag}` };
  return next;
}

// Gemma 4 thinking control: prepend <|think|> to system prompt to enable
// thinking. Do NOT use chat_template_kwargs for Gemma — it triggers an
// <unused49> token flood on many llama.cpp builds.
function applyThinkingControl(messages, profile, thinking) {
  if (profile?.thinking?.format !== 'gemma') return messages;
  if (!messages.length || messages[0].role !== 'system') return messages;
  const result = [...messages];
  const sys = result[0];
  const content = sys.content || '';
  if (thinking) {
    if (!content.startsWith('<|think|>')) {
      result[0] = { ...sys, content: '<|think|>\n' + content };
    }
  } else {
    result[0] = { ...sys, content: content.replace(/^<\|think\|>\n?/, '') };
    // Empty thinking token trick: Gemma 4 may spontaneously generate a
    // thought channel even when thinking is explicitly off. An empty
    // thinking block as assistant prefill signals "thinking already done."
    // Only safe when the last message is from the user (not mid-tool-chain).
    const last = result[result.length - 1];
    if (last?.role === 'user') {
      result.push({ role: 'assistant', content: '<|channel>thought\n<channel|>' });
    }
  }
  return result;
}

function resolveProfile(config) {
  let models = config?.models;
  // Callers often pass only config.llm — try the cached full config as fallback.
  if (!models || typeof models !== 'object') {
    models = globalThis.__openforgeConfig?.models;
  }
  if (!models || typeof models !== 'object') return FALLBACK_PROFILE;
  const profiles = models.profiles || {};
  const active = models.active;
  if (active && profiles[active]) return profiles[active];
  const firstName = Object.keys(profiles)[0];
  if (firstName) {
    log.warn('models.active not set or unknown — using first profile', { active, used: firstName });
    return profiles[firstName];
  }
  return FALLBACK_PROFILE;
}

function selectSamplingParams(profile, thinking, template) {
  const base = thinking ? profile.sampling?.thinking : profile.sampling?.no_thinking;
  const params = { ...(base || {}) };
  if (template) {
    if (template.temperature != null) params.temperature = template.temperature;
    if (template.top_p != null) params.top_p = template.top_p;
    if (template.top_k != null) params.top_k = template.top_k;
    if (template.min_p != null) params.min_p = template.min_p;
    if (template.presence_penalty != null) params.presence_penalty = template.presence_penalty;
  }
  // Drop nulls — server may reject explicit nulls for these fields.
  for (const k of Object.keys(params)) {
    if (params[k] == null) delete params[k];
  }
  return params;
}

export function parseLLMResponse(data, profile = FALLBACK_PROFILE) {
  const choice = data.choices?.[0]?.message;
  if (!choice) throw new Error('Empty LLM response: choices array missing or empty. Server returned: ' + JSON.stringify(data).slice(0, 200));
  let content = choice.content || '';
  let thinking = null;
  const format = profile?.thinking?.format || 'qwen';
  switch (format) {
    case 'qwen':
    case 'deepseek':
      thinking = choice.reasoning_content || null;
      break;
    case 'gemma': {
      const gMatch = content.match(/<\|channel>thought\n([\s\S]*?)<channel\|>/);
      if (gMatch) {
        thinking = gMatch[1].trim() || null;
        content = content.replace(/<\|channel>thought\n[\s\S]*?<channel\|>/g, '').trim();
      }
      content = content.replace(/<\|channel>thought\n<channel\|>/g, '').trim();
      break;
    }
    case 'generic': {
      const match = content.match(/<think>([\s\S]*?)<\/think>/);
      if (match) {
        thinking = match[1].trim();
        content = content.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      }
      break;
    }
    case 'none':
      thinking = null;
      break;
    default:
      thinking = choice.reasoning_content || null;
  }
  return {
    content,
    thinking,
    toolCalls: choice.tool_calls || [],
    finishReason: data.choices[0].finish_reason,
    usage: data.usage,
  };
}

export class RealLLMClient {
  constructor(config = {}) {
    this.profile = resolveProfile(config);
    this.endpoint = config?.llm?.endpoint || config?.endpoint || 'http://localhost:8080/v1';
    this.apiKey = config?.llm?.api_key || config?.api_key || '';
    this.timeout = this.profile.timeout ?? defaultConfig.llm.timeout;
    this.retries = this.profile.retries ?? 3;
    this.retryBackoffMs = config?.llm?.retry_backoff_ms ?? config?.retry_backoff_ms ?? 750;
    // Soft-switch is per-profile but allow a config override for diagnostics.
    this.useSoftSwitch = config?.llm?.use_soft_switch ?? this.profile.thinking?.soft_switch ?? true;
  }

  buildRequestBody(messages, options = {}) {
    const template = options.agent?.template;
    // Thinking mode is a profile-level decision. Templates do not vote on it.
    // Honor an explicit per-call `thinking` override (CLI/runtime), otherwise
    // mirror what the active model profile supports.
    const thinking = typeof options.thinking === 'boolean'
      ? options.thinking
      : this.profile.thinking?.supported !== false;
    const sampling = selectSamplingParams(this.profile, thinking, template);
    const softSwitched = (this.useSoftSwitch && this.profile.thinking?.soft_switch)
      ? appendThinkingSwitch(messages, thinking)
      : messages;
    const finalMessages = applyThinkingControl(softSwitched, this.profile, thinking);

    // max_tokens is ALWAYS the active profile's value. Templates do not get to
    // override this — single source of truth for context-window budgeting.
    const body = {
      model: this.profile.gguf || this.profile.local_path,
      messages: finalMessages,
      cache_prompt: true,
      max_tokens: this.profile.max_tokens,
      stream: options.stream ?? false,
      ...sampling,
    };

    const dry = this.profile.dry;
    if (dry) {
      body.dry_multiplier = dry.multiplier ?? 0.8;
      body.dry_base = dry.base ?? 1.75;
      body.dry_allowed_length = dry.allowed_length ?? 2;
      body.dry_penalty_last_n = dry.penalty_last_n ?? -1;
      if (dry.sequence_breakers) body.dry_sequence_breakers = dry.sequence_breakers;
    }
    body.repeat_penalty = 1.0;

    if (this.profile.thinking?.supported && this.profile.thinking?.enable_param) {
      const value = thinking ? this.profile.thinking.enable_value : this.profile.thinking.disable_value;
      if (value != null) body[this.profile.thinking.enable_param] = value;
    }

    if (options.tools?.length && this.profile.tools?.supported !== false) {
      body.tools = options.tools;
      body.tool_choice = options.tool_choice || 'auto';
      // High presence_penalty causes Qwen to invent tool name variants
      // ("read-file" instead of "read_file"). Profile may force a safer value.
      if (this.profile.tools?.presence_penalty_override != null) {
        body.presence_penalty = this.profile.tools.presence_penalty_override;
      }
    }
    return body;
  }

  async sendChatRequest(body, options = {}) {
    const ctrl = new AbortController();
    const timeoutSig = setTimeout(() => ctrl.abort(), this.timeout);
    const upstream = options.signal;
    if (upstream) {
      if (upstream.aborted) ctrl.abort();
      else upstream.addEventListener('abort', () => ctrl.abort(), { once: true });
    }
    const headers = { 'Content-Type': 'application/json' };
    if (this.apiKey) headers['Authorization'] = `Bearer ${this.apiKey}`;

    try {
      const response = await fetch(`${this.endpoint}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        const msg = errBody.error?.message || `HTTP ${response.status}`;
        throw new Error(`LLM ${response.status}: ${msg}`);
      }
      if (options.stream) {
        return parseSSEStream(response.body, options.onToken, this.profile, { abortController: ctrl });
      }
      const data = await response.json();
      return parseLLMResponse(data, this.profile);
    } finally {
      clearTimeout(timeoutSig);
    }
  }

  async chat(messages, options = {}) {
    const body = this.buildRequestBody(messages, options);
    let lastErr;
    for (let attempt = 0; attempt < this.retries; attempt++) {
      try {
        return await this.sendChatRequest(body, options);
      } catch (err) {
        lastErr = err;
        log.warn('llm call failed', { attempt: attempt + 1, retries: this.retries, err: err.message });
        if (attempt === this.retries - 1) throw err;
        await delay(this.retryBackoffMs * (attempt + 1));
      }
    }
    throw lastErr;
  }
}

function activeProfileName(config) {
  return config?.models?.active || '__fallback__';
}

export function getClient(config) {
  if (isTestMode()) return getMockClient();
  const wantedProfile = activeProfileName(config);
  const profile = resolveProfile(config);
  const fingerprint = `${wantedProfile}:${profile.gguf}:${profile.max_tokens}:${profile.context_size}`;
  if (
    !globalThis.__openforgeRealClient ||
    globalThis.__openforgeRealClientFingerprint !== fingerprint
  ) {
    globalThis.__openforgeRealClient = new RealLLMClient(config);
    globalThis.__openforgeRealClientFingerprint = fingerprint;
  }
  return globalThis.__openforgeRealClient;
}

export function resetClients() {
  globalThis.__openforgeRealClient = undefined;
  globalThis.__openforgeRealClientProfile = undefined;
}

export { isTestMode, FALLBACK_PROFILE, resolveProfile };
