import { describe, it, expect, vi } from 'vitest';
import '../setup.js';
import { startVisionServer, waitForServer, stopVisionServer } from '../../lib/visual/vision-server.js';

describe('vision-server', () => {
  it('startVisionServer spawns llama-server with -m and the right port', () => {
    const calls = [];
    const fakeProc = {
      stderr: { on: vi.fn() },
      on: vi.fn(),
      killed: false,
      kill: vi.fn(),
    };
    const spawnFn = (cmd, args, opts) => {
      calls.push({ cmd, args, opts });
      return fakeProc;
    };
    const result = startVisionServer(
      {
        local_path: '/some/model.gguf',
        endpoint: 'http://localhost:8081/v1',
        context_size: 8192,
        max_tokens: 2048,
      },
      { spawnFn },
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].cmd).toBe('llama-server');
    expect(calls[0].args).toContain('-m');
    expect(calls[0].args).toContain('/some/model.gguf');
    expect(calls[0].args).toContain('--port');
    expect(calls[0].args).toContain('8081');
    expect(typeof result.getStderr).toBe('function');
    expect(result.proc).toBe(fakeProc);
  });

  it('startVisionServer translates ENOENT into a friendly error', () => {
    const spawnFn = () => {
      const err = new Error('spawn ENOENT');
      err.code = 'ENOENT';
      throw err;
    };
    expect(() => startVisionServer({ local_path: '/x' }, { spawnFn })).toThrow(/llama-server not found in PATH/);
  });

  it('waitForServer resolves when /v1/models returns 200', async () => {
    let calls = 0;
    const fetchFn = async () => {
      calls++;
      return { ok: true, status: 200 };
    };
    const ok = await waitForServer('http://localhost:8081/v1', { fetchFn, intervalMs: 5, maxWaitMs: 1000 });
    expect(ok).toBe(true);
    expect(calls).toBeGreaterThan(0);
  });

  it('waitForServer throws after maxWaitMs of failures', async () => {
    const fetchFn = async () => { throw new Error('refused'); };
    await expect(
      waitForServer('http://localhost:8081/v1', { fetchFn, intervalMs: 5, maxWaitMs: 50 }),
    ).rejects.toThrow(/did not respond within/);
  });

  it('stopVisionServer is a no-op when proc is null/already killed', () => {
    expect(() => stopVisionServer(null)).not.toThrow();
    const dead = { killed: true, kill: vi.fn() };
    stopVisionServer(dead);
    expect(dead.kill).not.toHaveBeenCalled();
  });

  it('stopVisionServer sends SIGTERM on a live process', () => {
    const proc = { killed: false, kill: vi.fn() };
    stopVisionServer(proc);
    expect(proc.kill).toHaveBeenCalledWith('SIGTERM');
  });
});
