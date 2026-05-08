import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import './setup.js';
import { Orchestrator, hasCheckpoint, loadCheckpoint, loadArtifact } from '../src/index.js';

let projectRoot;

beforeEach(() => {
  projectRoot = path.join(os.tmpdir(), 'openforge-orch-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(projectRoot, { recursive: true });
});

afterEach(() => {
  try { rmSync(projectRoot, { recursive: true, force: true }); } catch {}
});

function makePhase(name, exec) {
  return { name, run: exec };
}

describe('Orchestrator', () => {
  it('runs phases sequentially and returns artifacts', async () => {
    const order = [];
    const phases = [
      makePhase('a', async (ctx) => { order.push('a'); return { value: 1 }; }),
      makePhase('b', async (ctx) => { order.push('b'); expect(ctx.prior.a.value).toBe(1); return { value: 2 }; }),
      makePhase('c', async (ctx) => { order.push('c'); expect(ctx.prior.b.value).toBe(2); return { value: 3 }; }),
    ];
    const orch = new Orchestrator({ phases, sessionId: 's1', projectRoot });
    const result = await orch.run();
    expect(order).toEqual(['a', 'b', 'c']);
    expect(result.phases.every((p) => p.status === 'complete')).toBe(true);
    expect(result.artifacts.c.value).toBe(3);
  });

  it('saves a checkpoint after each phase', async () => {
    const phases = [
      makePhase('a', async () => ({ value: 1 })),
      makePhase('b', async () => ({ value: 2 })),
    ];
    const orch = new Orchestrator({ phases, sessionId: 's2', projectRoot });
    await orch.run();
    expect(hasCheckpoint(projectRoot, 's2')).toBe(true);
    const state = loadCheckpoint(projectRoot, 's2');
    expect(state.phases.every((p) => p.status === 'complete')).toBe(true);
    expect(loadArtifact(projectRoot, 's2', 'a')).toEqual({ value: 1 });
    expect(loadArtifact(projectRoot, 's2', 'b')).toEqual({ value: 2 });
  });

  it('skips completed phases on resume', async () => {
    const callCounts = { a: 0, b: 0 };
    const phasesA = [
      makePhase('a', async () => { callCounts.a++; return { value: 'first-run' }; }),
      makePhase('b', async () => { callCounts.b++; throw new Error('forced fail'); }),
    ];
    const orch1 = new Orchestrator({ phases: phasesA, sessionId: 's3', projectRoot });
    await expect(orch1.run()).rejects.toThrow(/forced fail/);
    expect(callCounts.a).toBe(1);
    expect(callCounts.b).toBe(1);

    const phasesB = [
      makePhase('a', async () => { callCounts.a++; return { value: 'should-not-run' }; }),
      makePhase('b', async () => { callCounts.b++; return { value: 2 }; }),
    ];
    const orch2 = new Orchestrator({ phases: phasesB, sessionId: 's3', projectRoot });
    const result = await orch2.run({ resume: true });
    expect(callCounts.a).toBe(1);
    expect(callCounts.b).toBe(2);
    expect(result.artifacts.a.value).toBe('first-run');
    expect(result.artifacts.b.value).toBe(2);
  });

  it('emits phase events through the emit hook', async () => {
    const events = [];
    const phases = [
      makePhase('a', async () => ({})),
      makePhase('b', async () => ({})),
    ];
    const orch = new Orchestrator({ phases, sessionId: 's4', projectRoot, emit: (e) => events.push(e) });
    await orch.run();
    expect(events.find((e) => e.type === 'phase' && e.name === 'a' && e.status === 'in_progress')).toBeTruthy();
    expect(events.find((e) => e.type === 'phase' && e.name === 'a' && e.status === 'complete')).toBeTruthy();
  });

  it('aborts when abortSignal fires before next phase', async () => {
    const ac = new AbortController();
    const phases = [
      makePhase('a', async () => { ac.abort(); return {}; }),
      makePhase('b', async () => ({})),
    ];
    const orch = new Orchestrator({ phases, sessionId: 's5', projectRoot, abortSignal: ac.signal });
    await expect(orch.run()).rejects.toThrow(/aborted/);
  });
});
