import { describe, it, expect } from 'vitest';
import './setup.js';
import { extractJSON, extractFromResponse, runWithRetry, getSchema } from '../src/index.js';

describe('extractJSON', () => {
  it('parses raw JSON', () => {
    expect(extractJSON('{"a":1}')).toEqual({ a: 1 });
  });

  it('strips markdown fences before parsing', () => {
    expect(extractJSON('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJSON('```\n{"b":2}\n```')).toEqual({ b: 2 });
  });

  it('strips Qwen <think> tags before parsing', () => {
    expect(extractJSON('<think>I thought about this</think>\n{"a":1}')).toEqual({ a: 1 });
  });

  it('falls back to first {...} block when prefixed with prose', () => {
    expect(extractJSON('Sure! Here it is: {"a":1} done')).toEqual({ a: 1 });
  });

  it('returns null on totally unparseable input', () => {
    expect(extractJSON('{"a": ')).toBeNull();
    expect(extractJSON('not json at all and no braces')).toBeNull();
  });

  it('handles arrays as top-level', () => {
    expect(extractJSON('[1, 2, 3]')).toEqual([1, 2, 3]);
  });

  it('returns null for null/undefined input', () => {
    expect(extractJSON(null)).toBeNull();
    expect(extractJSON(undefined)).toBeNull();
  });
});

describe('extractFromResponse', () => {
  it('falls back to thinking field when content has no JSON', () => {
    const r = extractFromResponse({
      content: '',
      thinking: '{"findings":[],"summary":"clean"}',
    });
    expect(r).toEqual({ findings: [], summary: 'clean' });
  });

  it('prefers content over thinking', () => {
    const r = extractFromResponse({
      content: '{"src":"content"}',
      thinking: '{"src":"thinking"}',
    });
    expect(r).toEqual({ src: 'content' });
  });
});

describe('runWithRetry', () => {
  it('returns immediately on success', async () => {
    let calls = 0;
    const result = await runWithRetry({
      schemaName: 'findings',
      callFn: async () => {
        calls++;
        return { content: '{"findings":[],"summary":"ok"}' };
      },
    });
    expect(result.attempts).toBe(1);
    expect(calls).toBe(1);
    expect(result.parsed.summary).toBe('ok');
  });

  it('retries up to 3 times on validation failure with error feedback', async () => {
    let calls = 0;
    const notes = [];
    const result = await runWithRetry({
      schemaName: 'findings',
      callFn: async (extraNote) => {
        calls++;
        notes.push(extraNote);
        if (calls < 3) return { content: '{"bad":"shape"}' };
        return { content: '{"findings":[],"summary":"ok"}' };
      },
    });
    expect(calls).toBe(3);
    expect(result.attempts).toBe(3);
    expect(notes[0]).toBeNull();
    expect(notes[1]).toMatch(/schema validation failed/i);
  });

  it('throws after maxRetries exhausted', async () => {
    await expect(
      runWithRetry({
        schemaName: 'findings',
        callFn: async () => ({ content: 'not json' }),
        maxRetries: 2,
      }),
    ).rejects.toThrow();
  });

  it('passes through when no schema name', async () => {
    const result = await runWithRetry({
      schemaName: null,
      callFn: async () => ({ content: 'plain text' }),
    });
    expect(result.parsed).toBeNull();
    expect(result.response.content).toBe('plain text');
  });
});

describe('getSchema', () => {
  it('returns the findings schema', () => {
    const s = getSchema('findings');
    expect(s).toBeTruthy();
    const ok = s.safeParse({ findings: [], summary: '' });
    expect(ok.success).toBe(true);
  });

  it('returns null for unknown name', () => {
    expect(getSchema('nonexistent')).toBeNull();
  });
});
