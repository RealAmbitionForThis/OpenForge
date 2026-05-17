import { z } from 'zod';
import { findingsSchema, planSchema, verdictSchema, systemMapSchema, summarySchema, workstreamsSchema, codingModeSchema } from '../schemas/index.js';
import { createLogger } from './log.js';

const log = createLogger('validator');

const SCHEMA_REGISTRY = {
  findings: findingsSchema,
  plan: planSchema,
  workstreams: workstreamsSchema,
  verdict: verdictSchema,
  'system-map': systemMapSchema,
  summary: summarySchema,
  'coding-mode': codingModeSchema,
  text: z.string(),
  any: z.any(),
};

export function getSchema(name) {
  if (!name) return null;
  return SCHEMA_REGISTRY[name] || null;
}

function stripThinkingTags(raw) {
  return raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

function normalizeQuotes(text) {
  return text
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
}

function stripTrailingCommas(text) {
  return text.replace(/,(\s*[}\]])/g, '$1');
}

function tryParse(text) {
  if (!text) return null;
  try {
    const value = JSON.parse(text);
    if (value === null) return null;
    if (typeof value !== 'object') return null;
    return value;
  } catch {
    return null;
  }
}

function tryParseLenient(text) {
  if (!text) return null;
  return (
    tryParse(text)
    || tryParse(stripTrailingCommas(text))
    || tryParse(stripTrailingCommas(normalizeQuotes(text)))
  );
}

// Yield every balanced open/close substring, longest first. String contents
// (with escape handling) are skipped so a `{` inside `"..."` doesn't count.
function* balancedCandidates(text, open, close) {
  const candidates = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== open) continue;
    let depth = 0;
    let inString = false;
    let escape = false;
    for (let j = i; j < text.length; j++) {
      const c = text[j];
      if (escape) { escape = false; continue; }
      if (c === '\\') { escape = true; continue; }
      if (c === '"') { inString = !inString; continue; }
      if (inString) continue;
      if (c === open) depth++;
      else if (c === close) {
        depth--;
        if (depth === 0) {
          candidates.push(text.slice(i, j + 1));
          break;
        }
      }
    }
  }
  candidates.sort((a, b) => b.length - a.length);
  for (const c of candidates) yield c;
}

export function extractJSON(raw) {
  if (raw == null) return null;
  if (typeof raw === 'object') return raw;

  const cleaned = stripThinkingTags(String(raw)).trim();
  if (!cleaned) return null;

  let parsed = tryParseLenient(cleaned);
  if (parsed !== null) return parsed;

  const fenceRe = /```(?:json|JSON)?\s*([\s\S]*?)```/g;
  let fence;
  while ((fence = fenceRe.exec(cleaned)) !== null) {
    parsed = tryParseLenient(fence[1].trim());
    if (parsed !== null) return parsed;
  }

  for (const candidate of balancedCandidates(cleaned, '{', '}')) {
    parsed = tryParseLenient(candidate);
    if (parsed !== null) return parsed;
  }

  for (const candidate of balancedCandidates(cleaned, '[', ']')) {
    parsed = tryParseLenient(candidate);
    if (parsed !== null) return parsed;
  }

  return null;
}

export function extractFromResponse(response) {
  if (!response) return null;
  const direct = extractJSON(response.content);
  if (direct !== null) return direct;
  if (response.thinking) {
    const fromThinking = extractJSON(response.thinking);
    if (fromThinking !== null) return fromThinking;
  }
  return null;
}

function getRawText(response) {
  if (!response) return null;
  if (typeof response.content === 'string' && response.content.trim()) {
    return stripThinkingTags(response.content);
  }
  if (typeof response.thinking === 'string' && response.thinking.trim()) {
    return response.thinking.trim();
  }
  return null;
}

function snippet(text, n = 500) {
  if (text == null) return '<empty>';
  const s = String(text);
  return s.length > n ? `${s.slice(0, n)}…[+${s.length - n} chars]` : s;
}

export async function runWithRetry({ schemaName, callFn, maxRetries = 3 }) {
  const schema = schemaName ? getSchema(schemaName) : null;
  const isTextSchema = schemaName === 'text';
  let lastErr;
  let lastRawSnippet = null;
  let extraNote = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const response = await callFn(extraNote);

    if (!schema) {
      const parsed = extractFromResponse(response);
      return { response, parsed, attempts: attempt + 1 };
    }

    if (isTextSchema) {
      const text = getRawText(response);
      if (text !== null) {
        const result = schema.safeParse(text);
        if (result.success) {
          return { response, parsed: result.data, attempts: attempt + 1 };
        }
      }
      lastErr = new Error('Empty text response');
      lastRawSnippet = snippet(getRawText(response));
      extraNote = 'Your previous reply was empty. Provide a non-empty plain-text answer.';
      log.warn('text validation retry', { attempt: attempt + 1, schemaName, raw: lastRawSnippet });
      continue;
    }

    const parsed = extractFromResponse(response);
    if (parsed !== null) {
      const result = schema.safeParse(parsed);
      if (result.success) {
        return { response, parsed: result.data, attempts: attempt + 1 };
      }
      lastErr = new Error('Schema validation failed: ' + result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
      lastRawSnippet = snippet(getRawText(response));
      extraNote = `Your previous output failed schema validation. Errors: ${lastErr.message}. Reply with valid JSON matching the requested schema. Start with { end with }. No prose.`;
    } else {
      lastErr = new Error('No JSON could be extracted from the response');
      lastRawSnippet = snippet(getRawText(response));
      extraNote = 'Your previous output contained no parseable JSON. Reply with ONLY a single JSON object. Start with { end with }. No markdown, no prose.';
    }
    log.warn('validation retry', { attempt: attempt + 1, schemaName, error: lastErr.message, raw: lastRawSnippet });
  }

  const final = lastErr || new Error('Validation failed after retries');
  if (lastRawSnippet) {
    final.message = `${final.message} (last response: ${lastRawSnippet})`;
  }
  log.error('validation failed after retries', { schemaName, error: final.message });
  throw final;
}
