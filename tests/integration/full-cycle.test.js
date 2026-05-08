import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import '../setup.js';
import { Orchestrator } from '@openforge/agents';
import { understandPhase } from '../../lib/phases/understand.js';
import { planPhase } from '../../lib/phases/plan.js';
import { executePhase } from '../../lib/phases/execute.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_SRC = path.resolve(HERE, '..', 'fixtures', 'sample-project');

let workRoot;

beforeEach(() => {
  workRoot = path.join(os.tmpdir(), 'openforge-fc-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(workRoot, { recursive: true });
  cpSync(FIXTURE_SRC, workRoot, { recursive: true });
});

afterEach(() => {
  try { rmSync(workRoot, { recursive: true, force: true }); } catch {}
});

describe('Full cycle: understand → plan → execute', () => {
  it('runs all three phases against the fixture, writes a file, saves checkpoints', async () => {
    const sessionId = 'fc-' + Math.random().toString(36).slice(2, 8);
    const events = [];
    const orch = new Orchestrator({
      phases: [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'execute', run: executePhase },
      ],
      sessionId,
      projectRoot: workRoot,
      config: { llm: {}, agents: { context_budget: 32000 } },
      emit: (e) => events.push(e),
    });

    const result = await orch.run();

    expect(result.phases.every((p) => p.status === 'complete')).toBe(true);
    expect(result.artifacts.understand?.systemMap?.language).toBeDefined();
    expect(result.artifacts.plan?.plan?.steps?.length).toBeGreaterThan(0);
    expect(result.artifacts.execute?.stepsExecuted).toBeGreaterThan(0);

    expect(existsSync(path.join(workRoot, '.forge', 'checkpoints', sessionId, 'state.json'))).toBe(true);
    expect(existsSync(path.join(workRoot, '.forge', 'checkpoints', sessionId, 'artifacts', 'plan.json'))).toBe(true);

    expect(existsSync(path.join(workRoot, 'models', 'Order.js'))).toBe(true);

    expect(events.some((e) => e.type === 'phase' && e.name === 'understand' && e.status === 'complete')).toBe(true);
    expect(events.some((e) => e.type === 'phase' && e.name === 'execute' && e.status === 'complete')).toBe(true);
    expect(events.some((e) => e.type === 'tool_call_start')).toBe(true);
  }, 30000);
});
