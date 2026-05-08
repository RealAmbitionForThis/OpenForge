import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { startVisionServer } from '../../lib/visual/vision-server.js';
import { validateVisualTestingConfig } from '../../lib/visual/config.js';
import { RealLLMClient, resetClients } from '@openforge/agents';

let workRoot;
beforeEach(() => {
  process.env.OPENFORGE_TEST_MODE = 'true';
  workRoot = path.join(os.tmpdir(), 'openforge-vision-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(workRoot, { recursive: true });
  resetClients();
});
afterEach(() => {
  try { rmSync(workRoot, { recursive: true, force: true }); } catch {}
});

function visionProfile(overrides = {}) {
  return {
    display_name: 'Qwen3-VL 8B Instruct',
    type: 'vision',
    local_path: path.join(workRoot, 'model.gguf'),
    mmproj_path: path.join(workRoot, 'mmproj-F16.gguf'),
    gguf: 'qwen3-vl-8b-instruct',
    endpoint: 'http://localhost:8081/v1',
    context_size: 8192,
    max_tokens: 2048,
    thinking: { supported: false, format: 'none' },
    sampling: {
      thinking: { temperature: 0.3, top_p: 0.9, top_k: 20 },
      no_thinking: { temperature: 0.3, top_p: 0.9, top_k: 20 },
    },
    tools: { supported: false, format: 'none' },
    timeout: 30000,
    retries: 2,
    ...overrides,
  };
}

describe('Vision profile + mmproj', () => {
  it('thinking.supported=false → no thinking params or chat_template_kwargs in request body', async () => {
    let captured = null;
    globalThis.fetch = vi.fn(async (_url, init) => {
      captured = JSON.parse(init.body);
      return new Response(JSON.stringify({
        choices: [{ message: { content: 'No issues found.' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }), { status: 200 });
    });
    const config = { models: { active: 'vision', profiles: { vision: visionProfile() } } };
    const client = new RealLLMClient(config);
    await client.chat([{ role: 'user', content: 'hi' }], { agent: { template: { name: 'vision-analyzer' } } });
    expect(captured.chat_template_kwargs).toBeUndefined();
    // Both sampling blocks are identical — temperature 0.3 either way
    expect(captured.temperature).toBe(0.3);
  });

  it('mmproj_path → --mmproj flag included in server args', () => {
    writeFileSync(path.join(workRoot, 'model.gguf'), 'fake-gguf');
    writeFileSync(path.join(workRoot, 'mmproj-F16.gguf'), 'fake-mmproj');
    const captured = { args: null };
    const spawnFn = vi.fn(() => {
      const proc = { stderr: { on: () => {} }, on: () => {}, killed: false };
      return proc;
    });
    spawnFn.mockImplementation((bin, args) => {
      captured.args = args;
      return { stderr: { on: () => {} }, on: () => {}, killed: false };
    });
    startVisionServer(visionProfile(), { spawnFn });
    expect(captured.args).toContain('--mmproj');
    const idx = captured.args.indexOf('--mmproj');
    expect(captured.args[idx + 1]).toBe(path.join(workRoot, 'mmproj-F16.gguf'));
  });

  it('mmproj_path file missing → clear error on startup', () => {
    writeFileSync(path.join(workRoot, 'model.gguf'), 'fake-gguf');
    const profile = visionProfile({ mmproj_path: path.join(workRoot, 'does-not-exist.gguf') });
    const spawnFn = vi.fn();
    expect(() => startVisionServer(profile, { spawnFn })).toThrow(/Vision projector file not found/);
    expect(spawnFn).not.toHaveBeenCalled();
  });

  it('tools.supported=false → no tools in request body even when caller passes tools', async () => {
    let captured = null;
    globalThis.fetch = vi.fn(async (_url, init) => {
      captured = JSON.parse(init.body);
      return new Response(JSON.stringify({
        choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }), { status: 200 });
    });
    const config = { models: { active: 'vision', profiles: { vision: visionProfile() } } };
    const client = new RealLLMClient(config);
    await client.chat([{ role: 'user', content: 'hi' }], {
      agent: { template: { name: 'vision-analyzer' } },
      tools: [{ type: 'function', function: { name: 'noop' } }],
    });
    expect(captured.tools).toBeUndefined();
    expect(captured.tool_choice).toBeUndefined();
  });

  it('validateVisualTestingConfig surfaces missing mmproj with actionable message', () => {
    writeFileSync(path.join(workRoot, 'model.gguf'), 'fake-gguf');
    const config = {
      visual_testing: {
        vision_model: 'vision',
        pages: [{ path: '/', name: 'L', actions: [] }],
      },
      models: { profiles: { vision: visionProfile({ mmproj_path: path.join(workRoot, 'missing.gguf') }) } },
    };
    expect(() => validateVisualTestingConfig(config, workRoot)).toThrow(/Vision projector not found/);
  });
});
