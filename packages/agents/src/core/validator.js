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

function tryParse(text) {
  if (!text) return null;
  try {
    const value = JSON.parse(text);
    // Agents must return objects or arrays. Primitives (42, true, "string")
    // are never valid agent output and should fail validation immediately.
    if (value === null) return null;
    if (typeof value !== 'object') return null;
    return value;
  } catch {
    return null;
  }
}

export function extractJSON(raw) {
  if (raw == null) return null;
  if (typeof raw === 'object') return raw;

  let cleaned = stripThinkingTags(String(raw)).trim();
  if (!cleaned) return null;

  let parsed = tryParse(cleaned);
  if (parsed !== null) return parsed;

  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) {
    parsed = tryParse(fenceMatch[1].trim());
    if (parsed !== null) return parsed;
  }

  const braceStart = cleaned.indexOf('{');
  const braceEnd = cleaned.lastIndexOf('}');
  if (braceStart !== -1 && braceEnd > braceStart) {
    parsed = tryParse(cleaned.slice(braceStart, braceEnd + 1));
    if (parsed !== null) return parsed;
  }

  const bracketStart = cleaned.indexOf('[');
  const bracketEnd = cleaned.lastIndexOf(']');
  if (bracketStart !== -1 && bracketEnd > bracketStart) {
    parsed = tryParse(cleaned.slice(bracketStart, bracketEnd + 1));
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

export async function runWithRetry({ schemaName, callFn, maxRetries = 3 }) {
  const schema = schemaName ? getSchema(schemaName) : null;
  const isTextSchema = schemaName === 'text';
  let lastErr;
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
      extraNote = 'Your previous reply was empty. Provide a non-empty plain-text answer.';
      log.warn('text validation retry', { attempt: attempt + 1 });
      continue;
    }

    const parsed = extractFromResponse(response);
    if (parsed !== null) {
      const result = schema.safeParse(parsed);
      if (result.success) {
        return { response, parsed: result.data, attempts: attempt + 1 };
      }
      lastErr = new Error('Schema validation failed: ' + result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
      extraNote = `Your previous output failed schema validation. Errors: ${lastErr.message}. Reply with valid JSON matching the requested schema. Start with { end with }. No prose.`;
    } else {
      lastErr = new Error('No JSON could be extracted from the response');
      extraNote = 'Your previous output contained no parseable JSON. Reply with ONLY a single JSON object. Start with { end with }. No markdown, no prose.';
    }
    log.warn('validation retry', { attempt: attempt + 1, error: lastErr.message });
  }

  throw lastErr || new Error('Validation failed after retries');
}
