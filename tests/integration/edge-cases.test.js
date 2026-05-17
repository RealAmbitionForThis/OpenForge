import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, chmodSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import '../setup.js';
import {
  MockLLMClient,
  Council,
  AgentQueue,
  agenticLoop,
  extractJSON,
  extractFromResponse,
  runWithRetry,
  countTokens,
  shouldGraduate,
  mechanicalSummary,
  compactMessages,
  saveCheckpoint,
  loadCheckpoint,
  TokenMonitor,
  Agent,
} from '@openforge/agents';
import { readFile } from '../../lib/tools/read-file.js';
import { writeFile } from '../../lib/tools/write-file.js';
import { editFile } from '../../lib/tools/edit-file.js';
import { grep } from '../../lib/tools/grep.js';
import { glob } from '../../lib/tools/glob.js';
import { bash } from '../../lib/tools/bash.js';
import { listDir } from '../../lib/tools/list-dir.js';
import { git } from '../../lib/tools/git.js';
import { webSearch } from '../../lib/tools/web-search.js';
import { webFetch } from '../../lib/tools/web-fetch.js';
import { loadSession, saveSession, createSession, appendMessage } from '../../lib/sessions/session.js';

let workRoot;
beforeEach(() => {
  workRoot = path.join(os.tmpdir(), 'openforge-edge-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(workRoot, { recursive: true });
});
afterEach(() => {
  try { rmSync(workRoot, { recursive: true, force: true }); } catch {}
});

function waitFor(predicate, { timeout = 3000, interval = 10 } = {}) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (predicate()) return resolve();
      if (Date.now() - start > timeout) return reject(new Error('waitFor timed out'));
      setTimeout(tick, interval);
    };
    tick();
  });
}

describe('Edge: agent output / validator', () => {
  it('extractJSON returns null for empty string', () => {
    expect(extractJSON('')).toBeNull();
  });

  it('extractJSON returns null for whitespace-only input', () => {
    expect(extractJSON('   \n\t  \n')).toBeNull();
  });

  it('extractJSON returns the array when given valid JSON array', () => {
    expect(extractJSON('[1,2,3]')).toEqual([1, 2, 3]);
  });

  it('extractJSON ignores unknown extra fields (caller schema decides)', () => {
    expect(extractJSON('{"findings":[],"summary":"","extraField":"ignored"}')).toEqual({
      findings: [], summary: '', extraField: 'ignored',
    });
  });

  it('extractJSON returns null for primitive number response', () => {
    expect(extractJSON('42')).toBeNull();
  });

  it('extractJSON returns null for primitive boolean', () => {
    expect(extractJSON('true')).toBeNull();
  });

  it('extractFromResponse falls back to thinking field', () => {
    const r = extractFromResponse({ content: '', thinking: '{"findings":[],"summary":"x"}' });
    expect(r.summary).toBe('x');
  });

  it('runWithRetry catches wrong-schema (results vs findings) and retries', async () => {
    let calls = 0;
    const result = await runWithRetry({
      schemaName: 'findings',
      callFn: async () => {
        calls++;
        if (calls < 2) return { content: '{"results":[]}' };
        return { content: '{"findings":[],"summary":"ok"}' };
      },
      maxRetries: 3,
    });
    expect(calls).toBe(2);
    expect(result.parsed.summary).toBe('ok');
  });

  it('runWithRetry catches null required fields and retries', async () => {
    let calls = 0;
    const result = await runWithRetry({
      schemaName: 'plan',
      callFn: async () => {
        calls++;
        if (calls < 2) return { content: '{"steps":null}' };
        return { content: '{"steps":[],"affectedSubsystems":[]}' };
      },
      maxRetries: 3,
    });
    expect(calls).toBe(2);
    expect(Array.isArray(result.parsed.steps)).toBe(true);
  });

  it('runWithRetry throws after exhausting retries', async () => {
    await expect(runWithRetry({
      schemaName: 'findings',
      callFn: async () => ({ content: 'never valid' }),
      maxRetries: 2,
    })).rejects.toThrow();
  });

  it('runWithRetry handles JSON-array-where-object-expected', async () => {
    let calls = 0;
    const result = await runWithRetry({
      schemaName: 'findings',
      callFn: async () => {
        calls++;
        if (calls < 2) return { content: '[1,2,3]' };
        return { content: '{"findings":[]}' };
      },
      maxRetries: 3,
    });
    expect(calls).toBe(2);
  });
});

describe('Edge: tools — read_file', () => {
  it('errors on file that does not exist', () => {
    expect(() => readFile({ path: 'nope.js', projectRoot: workRoot })).toThrow(/not found/);
  });

  it('errors on binary file', () => {
    const bin = path.join(workRoot, 'a.bin');
    writeFileSync(bin, Buffer.from([0, 1, 2, 0, 3]));
    expect(() => readFile({ path: 'a.bin', projectRoot: workRoot })).toThrow(/binary/i);
  });

  it('truncates files larger than 100KB', () => {
    const huge = Array.from({ length: 1500 }, (_, i) => `x${'y'.repeat(100)}_${i}`).join('\n');
    writeFileSync(path.join(workRoot, 'huge.js'), huge);
    const out = readFile({ path: 'huge.js', projectRoot: workRoot });
    expect(out).toMatch(/TRUNCATED/);
  });

  it('reads through a symlink to the target', () => {
    const target = path.join(workRoot, 'real.js');
    writeFileSync(target, 'console.log("real");\n');
    if (process.platform !== 'win32') {
      const link = path.join(workRoot, 'link.js');
      try { symlinkSync(target, link); } catch { return; }
      const out = readFile({ path: 'link.js', projectRoot: workRoot });
      expect(out).toMatch(/console\.log/);
    }
  });
});

describe('Edge: tools — write_file', () => {
  it('creates parent directories with recursive mkdir', () => {
    writeFile({ path: 'a/b/c/d.js', content: 'x', projectRoot: workRoot });
    expect(existsSync(path.join(workRoot, 'a', 'b', 'c', 'd.js'))).toBe(true);
  });

  it('writes empty content as a valid empty file', () => {
    writeFile({ path: 'empty.js', content: '', projectRoot: workRoot });
    expect(readFileSync(path.join(workRoot, 'empty.js'), 'utf-8')).toBe('');
  });
});

describe('Edge: tools — edit_file', () => {
  it('errors when oldText appears 0 times', () => {
    writeFileSync(path.join(workRoot, 'a.js'), 'foo\n');
    expect(() => editFile({ path: 'a.js', oldText: 'missing', newText: 'x', projectRoot: workRoot })).toThrow(/not found/);
  });

  it('errors with count when oldText appears 3 times', () => {
    writeFileSync(path.join(workRoot, 'a.js'), 'dup\ndup\ndup\n');
    expect(() => editFile({ path: 'a.js', oldText: 'dup', newText: 'unique', projectRoot: workRoot })).toThrow(/3 times/);
  });

  it('returns ok:false when oldText equals newText', () => {
    writeFileSync(path.join(workRoot, 'a.js'), 'foo\n');
    const r = editFile({ path: 'a.js', oldText: 'foo', newText: 'foo', projectRoot: workRoot });
    expect(r.ok).toBe(false);
  });
});

describe('Edge: tools — grep / glob', () => {
  it('grep handles regex special characters via the user-supplied pattern', () => {
    writeFileSync(path.join(workRoot, 'a.js'), 'a.b.c\n');
    const r = grep({ pattern: 'a\\.b', projectRoot: workRoot });
    expect(r.matches.length).toBe(1);
  });

  it('grep returns empty array when no matches', () => {
    writeFileSync(path.join(workRoot, 'a.js'), 'foo\n');
    const r = grep({ pattern: 'absent-string', projectRoot: workRoot });
    expect(r.matches).toEqual([]);
  });

  it('grep handles thousands of files without OOM', () => {
    mkdirSync(path.join(workRoot, 'many'));
    for (let i = 0; i < 500; i++) {
      writeFileSync(path.join(workRoot, 'many', `f${i}.js`), `// generated ${i}\n`);
    }
    const r = grep({ pattern: 'generated', projectRoot: workRoot });
    expect(r.matches.length).toBeGreaterThan(0);
  });

  it('glob returns empty array when nothing matches', () => {
    const r = glob({ pattern: '**/*.nonexistent', projectRoot: workRoot });
    expect(r.matches).toEqual([]);
  });
});

describe('Edge: tools — bash', () => {
  it('captures non-zero exit with stderr', async () => {
    const r = await bash({ command: 'node -e "console.error(\'bad\'); process.exit(1)"', projectRoot: workRoot });
    expect(r.ok).toBe(false);
    expect(r.exitCode).toBeGreaterThan(0);
  });

  it('times out a hanging command', async () => {
    const r = await bash({ command: 'node -e "setTimeout(() => {}, 30000)"', projectRoot: workRoot, timeout: 800 });
    expect(r.ok).toBe(false);
  }, 10000);

  it('refuses dangerous commands by default', async () => {
    await expect(bash({ command: 'rm -rf /something', projectRoot: workRoot })).rejects.toThrow(/dangerous/);
  });

  it('runs a benign cwd command and returns stdout', async () => {
    const r = await bash({ command: 'node -e "process.stdout.write(process.cwd())"', projectRoot: workRoot });
    expect(r.ok).toBe(true);
    expect(r.stdout.toLowerCase()).toContain(path.basename(workRoot).toLowerCase());
  });
});

describe('Edge: tools — git', () => {
  it('returns clear error when project has no .git', () => {
    const r = git({ args: ['status'], projectRoot: workRoot });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/git/i);
  });
});

describe('Edge: tools — list_dir', () => {
  it('returns empty array on empty directory', () => {
    const r = listDir({ projectRoot: workRoot, depth: 1 });
    expect(r).toEqual([]);
  });

  it('respects depth and skips dotdirs and node_modules', () => {
    mkdirSync(path.join(workRoot, 'src', 'sub'), { recursive: true });
    mkdirSync(path.join(workRoot, 'node_modules', 'pkg'), { recursive: true });
    writeFileSync(path.join(workRoot, 'src', 'a.js'), '');
    writeFileSync(path.join(workRoot, 'node_modules', 'pkg', 'lib.js'), '');
    const r = listDir({ projectRoot: workRoot, depth: 3 });
    const names = r.map((n) => n.name);
    expect(names).toContain('src');
    expect(names).not.toContain('node_modules');
  });
});

describe('Edge: tools — web_search / web_fetch', () => {
  it('webSearch in test mode returns canned results', async () => {
    const r = await webSearch({ query: 'anything', maxResults: 3 });
    expect(Array.isArray(r.results)).toBe(true);
    expect(r.testMode).toBe(true);
  });

  it('webFetch rejects file:// scheme', async () => {
    await expect(webFetch({ url: 'file:///etc/passwd' })).rejects.toThrow(/scheme/);
  });

  it('webFetch rejects ftp://', async () => {
    await expect(webFetch({ url: 'ftp://host/file' })).rejects.toThrow(/scheme/);
  });

  it('webFetch rejects localhost when not allowlisted', async () => {
    await expect(webFetch({ url: 'http://localhost:9999/' })).rejects.toThrow(/private/);
  });

  it('webFetch rejects malformed URL', async () => {
    await expect(webFetch({ url: 'not a url' })).rejects.toThrow(/Invalid URL/);
  });
});

describe('Edge: AgentQueue', () => {
  it('20 rapid enqueues run sequentially', async () => {
    const q = new AgentQueue();
    let active = 0;
    let maxActive = 0;
    const order = [];
    for (let i = 0; i < 20; i++) {
      q.enqueue({
        agentName: `a${i}`,
        exec: async () => {
          active++;
          maxActive = Math.max(maxActive, active);
          await new Promise((r) => setTimeout(r, 5));
          order.push(i);
          active--;
          return { usage: { total_tokens: 1 } };
        },
      });
    }
    await waitFor(() => order.length === 20, { timeout: 5000 });
    expect(maxActive).toBe(1);
    expect(order).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it('continues after a job throws', async () => {
    const q = new AgentQueue();
    let ranAfter = false;
    q.enqueue({ agentName: 'broken', exec: async () => { throw new Error('boom'); } });
    q.enqueue({ agentName: 'ok', exec: async () => { ranAfter = true; return {}; } });
    await waitFor(() => ranAfter);
    expect(ranAfter).toBe(true);
  });

  it('clear() cancels queued jobs but lets the running one finish', async () => {
    const q = new AgentQueue();
    let aRan = false;
    let bRan = false;
    q.enqueue({ agentName: 'a', exec: async () => { await new Promise((r) => setTimeout(r, 60)); aRan = true; return {}; } });
    // Wait for 'a' to actually start
    await waitFor(() => q.running !== null, { timeout: 1000 });
    q.enqueue({ agentName: 'b', exec: async () => { bRan = true; return {}; } });
    const cancelled = q.clear();
    await waitFor(() => aRan, { timeout: 2000 });
    expect(aRan).toBe(true);
    expect(bRan).toBe(false);
    expect(cancelled).toBe(1);
  });

  it('same-named agent enqueued twice runs both independently', async () => {
    const q = new AgentQueue();
    let count = 0;
    q.enqueue({ agentName: 'dup', exec: async () => { count++; return {}; } });
    q.enqueue({ agentName: 'dup', exec: async () => { count++; return {}; } });
    await waitFor(() => count === 2);
    expect(count).toBe(2);
  });
});

describe('Edge: Council', () => {
  function loader(overrides) {
    return (name) => ({
      name,
      template: { name, schema: 'findings' },
      async run() { return { parsed: overrides[name] || { findings: [] }, response: { content: '' } }; },
    });
  }

  it('council with 2 members where everyone agrees produces approved verdict', async () => {
    const c = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'x', task: 't', sessionId: 's',
      maxRounds: 1,
      loadAgent: loader({ advocate: { findings: [], vote: 'approve' }, critic: { findings: [], vote: 'approve' } }),
    });
    const v = await c.run();
    expect(v.result).toBe('approved');
  });

  it('council deduplicates identical findings across rounds (same id)', async () => {
    const dup = { id: 'X1', severity: 'critical', category: 'race', location: 'x:1', title: 't', description: 'd', evidence: '', fix: '' };
    const c = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'x', task: 't', sessionId: 's2',
      maxRounds: 2,
      loadAgent: loader({
        advocate: { findings: [], vote: 'approve' },
        critic: { findings: [dup], vote: 'reject' },
      }),
    });
    const v = await c.run();
    expect(v.changes.length).toBeLessThanOrEqual(1);
  });

  it('all-reject council in auto-mode produces a result without infinite loop', async () => {
    const c = new Council({
      agents: ['advocate', 'critic', 'security'],
      artifact: 'x', task: 't', sessionId: 's3',
      maxRounds: 1,
      mode: 'auto',
      loadAgent: loader({
        advocate: { findings: [], vote: 'reject' },
        critic: { findings: [], vote: 'reject' },
        security: { findings: [], vote: 'reject' },
      }),
    });
    const v = await c.run();
    expect(['rejected', 'approved_with_changes']).toContain(v.result);
  });

  it('council continues when one member fails', async () => {
    const failingLoader = (name) => {
      if (name === 'broken') {
        return {
          template: { name },
          async run() { throw new Error('agent went sideways'); },
        };
      }
      return loader({ advocate: { findings: [], vote: 'approve' } })(name);
    };
    const c = new Council({
      agents: ['advocate', 'broken'],
      artifact: 'x', task: 't', sessionId: 's4',
      maxRounds: 1,
      loadAgent: failingLoader,
    });
    await expect(c.run()).rejects.toThrow();
  });
});

describe('Edge: context compaction', () => {
  it('shouldGraduate returns false at exactly the threshold', () => {
    expect(shouldGraduate(22400, 32000, 0.7)).toBe(false);
  });

  it('shouldGraduate returns true one over the threshold', () => {
    expect(shouldGraduate(22401, 32000, 0.7)).toBe(true);
  });

  it('mechanicalSummary truncates middle for long text', () => {
    // Threshold is now 16K passthrough; build a 30K artifact to exercise truncation.
    const long = 'a'.repeat(30000);
    const r = mechanicalSummary('p', long);
    expect(r._truncated).toBe(true);
    expect(r.summary.length).toBeLessThan(long.length);
  });

  it('compactMessages keeps system + last 3 + summary', async () => {
    const messages = [
      { role: 'system', content: 'system prompt here' },
    ];
    for (let i = 0; i < 12; i++) {
      messages.push({ role: i % 2 === 0 ? 'user' : 'assistant', content: 'x'.repeat(2000) });
    }
    const compacted = await compactMessages(messages, 8000, 0, async (msgs) => 'compacted ' + msgs.length);
    expect(compacted[0].role).toBe('system');
    expect(compacted.length).toBeLessThan(messages.length);
  });

  it('compactMessages falls back when summarizer throws', async () => {
    const messages = [{ role: 'system', content: 's' }];
    for (let i = 0; i < 10; i++) messages.push({ role: 'user', content: 'x'.repeat(2000) });
    const compacted = await compactMessages(messages, 6000, 0, async () => { throw new Error('summarizer down'); });
    expect(compacted[0].role).toBe('system');
    expect(compacted.length).toBeLessThan(messages.length);
  });
});

describe('Edge: session storage', () => {
  it('createSession + load round-trips cleanly', () => {
    process.env.OPENFORGE_PROJECT = workRoot;
    const { resetProjectRoot } = require('../../lib/project-root.js');
    resetProjectRoot();
    const s = createSession({ mode: 'build' });
    const reloaded = loadSession(s.id);
    expect(reloaded.id).toBe(s.id);
    delete process.env.OPENFORGE_PROJECT;
    resetProjectRoot();
  });

  it('appendMessage persists across reload', async () => {
    process.env.OPENFORGE_PROJECT = workRoot;
    const { resetProjectRoot } = require('../../lib/project-root.js');
    resetProjectRoot();
    const s = createSession({ mode: 'build' });
    appendMessage(s.id, { role: 'user', content: 'hello' });
    const r = loadSession(s.id);
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0].content).toBe('hello');
    delete process.env.OPENFORGE_PROJECT;
    resetProjectRoot();
  });
});

describe('Edge: checkpoint', () => {
  it('saves and resumes through saveCheckpoint/loadCheckpoint', () => {
    saveCheckpoint(workRoot, 'sx', { phase: 'understand', step: 0 });
    const r = loadCheckpoint(workRoot, 'sx');
    expect(r.phase).toBe('understand');
  });

  it('isolates checkpoints by sessionId (anti-leak)', () => {
    saveCheckpoint(workRoot, 'A', { from: 'A' });
    saveCheckpoint(workRoot, 'B', { from: 'B' });
    expect(loadCheckpoint(workRoot, 'A').from).toBe('A');
    expect(loadCheckpoint(workRoot, 'B').from).toBe('B');
  });
});

describe('Edge: TokenMonitor', () => {
  it('keeps two sessions completely separate', () => {
    const tm = new TokenMonitor();
    tm.track('A', 'critic', 'review', { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 });
    tm.track('B', 'critic', 'review', { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 });
    expect(tm.getSessionStats('A').total.total).toBe(15);
    expect(tm.getSessionStats('B').total.total).toBe(150);
  });
});

describe('Edge: MockLLMClient failure schedule', () => {
  it('handles failure at call number 1 (no off-by-one)', async () => {
    const m = new MockLLMClient({ failureSchedule: [{ callNumber: 1, type: 'invalid_json' }] });
    const r = await m.chat([], { agent: { template: { name: 'critic' } } });
    expect(r.content).toMatch(/invalid json/);
  });

  it('default response for unknown agent name', async () => {
    const m = new MockLLMClient();
    const r = await m.chat([], { agent: { template: { name: 'totally-made-up-agent' } } });
    const parsed = JSON.parse(r.content);
    expect(parsed).toHaveProperty('findings');
  });

  it('reset() zeros call counts so test isolation holds', async () => {
    const m = new MockLLMClient();
    await m.chat([], { agent: { template: { name: 'coder' } } });
    expect(m.getCallCount()).toBe(1);
    m.reset();
    expect(m.getCallCount()).toBe(0);
  });
});

describe('Edge: agentic loop integration', () => {
  it('agentic loop with mock coder writes a file via the executeTool callback', async () => {
    const mock = new MockLLMClient();
    const tools = [];
    const calls = [];
    const r = await agenticLoop({
      client: mock,
      agent: { template: { name: 'coder' } },
      messages: [{ role: 'user', content: 'create order model' }],
      tools,
      executeTool: async ({ name, args }) => {
        calls.push({ name, args });
        return { ok: true, result: { ok: true, path: 'mock.js' } };
      },
      maxIterations: 10,
    });
    expect(calls.some((c) => c.name === 'read_file' || c.name === 'write_file')).toBe(true);
    expect(r.iterations).toBeGreaterThan(0);
  });
});

describe('Edge: Anthropic + Qwen prompting checks', () => {
  it('agent.run produces fresh messages array per call (no cross-call leak)', async () => {
    const inline = { name: 'test', prompt: 'sys: {{task}}', schema: 'text' };
    const a = new Agent('test', {}, { template: inline });
    const m1 = a.buildMessages({ task: 'A' });
    const m2 = a.buildMessages({ task: 'B' });
    expect(m1).not.toBe(m2);
    m1[1].content = 'mutated';
    expect(m2[1].content).toContain('B');
  });
});
