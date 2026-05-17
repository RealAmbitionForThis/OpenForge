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

  it('accepts JSON with trailing commas', () => {
    expect(extractJSON('{"a":1,"b":[1,2,],}')).toEqual({ a: 1, b: [1, 2] });
  });

  it('accepts JSON wrapped in smart quotes from copy-paste artifacts', () => {
    expect(extractJSON('{“a”:“hi”}')).toEqual({ a: 'hi' });
  });

  it('picks the longest balanced object when prose contains stray braces', () => {
    const raw = 'Output format reminder: {} then the real answer: {"findings":[],"summary":"done"} ok';
    expect(extractJSON(raw)).toEqual({ findings: [], summary: 'done' });
  });

  it('tries every fenced block, not just the first', () => {
    const raw = '```\nnot json at all\n```\nactual answer below:\n```json\n{"ok":true}\n```';
    expect(extractJSON(raw)).toEqual({ ok: true });
  });

  it('ignores braces that appear inside JSON string values', () => {
    expect(extractJSON('Note: {"msg":"closing } in a string"}')).toEqual({ msg: 'closing } in a string' });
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

  it('embeds a snippet of the last raw response in the thrown error', async () => {
    let thrown;
    try {
      await runWithRetry({
        schemaName: 'findings',
        callFn: async () => ({ content: 'sorry I cannot help with that request' }),
        maxRetries: 1,
      });
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeDefined();
    expect(thrown.message).toMatch(/last response: sorry I cannot help/);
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
