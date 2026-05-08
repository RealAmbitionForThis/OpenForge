import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, cpSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import '../setup.js';
import { Orchestrator, Council, getTokenMonitor, agenticLoop, MockLLMClient, getMockClient } from '@openforge/agents';
import { understandPhase } from '../../lib/phases/understand.js';
import { planPhase } from '../../lib/phases/plan.js';
import { executePhase } from '../../lib/phases/execute.js';
import { councilReviewPhase } from '../../lib/phases/council-review.js';
import { reviewPhase } from '../../lib/phases/review.js';
import { reportPhase } from '../../lib/phases/report.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_SRC = path.resolve(HERE, '..', 'fixtures', 'sample-project');

let workRoot;
beforeEach(() => {
  workRoot = path.join(os.tmpdir(), 'openforge-wf-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(workRoot, { recursive: true });
  cpSync(FIXTURE_SRC, workRoot, { recursive: true });
});
afterEach(() => {
  try { rmSync(workRoot, { recursive: true, force: true }); } catch {}
});

function newSessionId(prefix) {
  return prefix + '-' + Math.random().toString(36).slice(2, 8);
}

describe('Workflow 1: build mode happy path', () => {
  it('runs understand → plan → execute and writes files via tool calls', async () => {
    const sessionId = newSessionId('w1');
    const orch = new Orchestrator({
      phases: [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'execute', run: executePhase },
      ],
      sessionId,
      projectRoot: workRoot,
      config: { llm: {}, agents: { context_budget: 32000 } },
    });
    const result = await orch.run();
    expect(result.artifacts.plan?.plan?.steps?.length).toBeGreaterThan(0);
    expect(result.artifacts.execute?.stepsExecuted).toBeGreaterThan(0);
    expect(existsSync(path.join(workRoot, 'models', 'Order.js'))).toBe(true);
  }, 30000);
});

describe('Workflow 2: plan mode is read-only', () => {
  it('runs understand → plan → report and writes NO source files (just .forge/output)', async () => {
    const sessionId = newSessionId('w2');
    const writesObserved = [];
    const events = [];
    const orch = new Orchestrator({
      phases: [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'report', run: reportPhase },
      ],
      sessionId,
      projectRoot: workRoot,
      config: { llm: {}, agents: { context_budget: 32000 } },
      emit: (e) => {
        events.push(e);
        if (e.type === 'tool_call_start' && (e.name === 'write_file' || e.name === 'edit_file')) {
          writesObserved.push(e);
        }
      },
    });
    await orch.run();
    expect(writesObserved).toHaveLength(0);
    expect(events.some((e) => e.type === 'plan_ready')).toBe(true);
    expect(existsSync(path.join(workRoot, 'models', 'Order.js'))).toBe(false);
    // Report file in .forge/output is fine — not a source file
    const reportDir = path.join(workRoot, '.forge', 'output');
    expect(existsSync(reportDir)).toBe(true);
  }, 30000);
});

describe('Workflow 3: review mode full pipeline', () => {
  it('runs specialists + consolidator and produces findings + health score', async () => {
    const sessionId = newSessionId('w3');
    const orch = new Orchestrator({
      phases: [
        { name: 'understand', run: understandPhase },
        { name: 'review', run: reviewPhase },
      ],
      sessionId,
      projectRoot: workRoot,
      config: {
        llm: {},
        agents: { context_budget: 32000 },
        review: { specialists: ['critic', 'security', 'edge-case'] },
      },
    });
    const result = await orch.run();
    const review = result.artifacts.review;
    expect(review).toBeTruthy();
    expect(typeof review.healthScore).toBe('number');
    expect(review.healthScore).toBeGreaterThanOrEqual(0);
    expect(review.healthScore).toBeLessThanOrEqual(100);
    expect(Array.isArray(review.findings)).toBe(true);
    for (const f of review.findings) {
      expect(f.id).toBeDefined();
      expect(f.severity).toMatch(/^(critical|important|minor|nit)$/);
      expect(f.location).toBeDefined();
      expect(f.title).toBeDefined();
    }
  }, 30000);
});

describe('Workflow 4: council debate runs until convergence (replaces fixed 3-round model)', () => {
  it('debate continues past round 2 when agents disagree with new evidence', async () => {
    const sessionId = newSessionId('w4');
    const events = [];
    let totalRounds = 0;
    // Each round each agent reports a NEW evidence line so stale doesn't trigger.
    let advCallCount = 0, critCallCount = 0;
    const c = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'plan: do thing',
      task: 'review',
      sessionId,
      projectRoot: workRoot,
      maxRounds: 6,
      loadAgent: (name) => ({
        template: { name, schema: 'findings' },
        async run() {
          if (name === 'critic') {
            const i = critCallCount++;
            return { parsed: {
              position: 'against', confidence: 0.9, newEvidence: [`crit-finding-${i}`], remainingDisagreement: 'transactions',
              findings: [{ id: `X${i}`, severity: 'critical', category: 'bug', location: 'x:1', title: 't', description: 'd', evidence: '', fix: 'do it' }],
              vote: 'reject',
            } };
          }
          const i = advCallCount++;
          return { parsed: {
            position: 'for', confidence: 0.8, newEvidence: [`adv-finding-${i}`],
            findings: [], vote: 'approve',
          } };
        },
      }),
      emit: (e) => {
        if (e.type === 'council_round') totalRounds = Math.max(totalRounds, e.round);
        events.push(e);
      },
    });
    const v = await c.run();
    expect(totalRounds).toBeGreaterThan(2);
    expect(v.changes).toContain('do it');
  });
});

describe('Workflow 5: auto-mode runs unattended after unanimous council', () => {
  it('council in auto mode + unanimous approval returns approved without prompting', async () => {
    const sessionId = newSessionId('w5');
    const c = new Council({
      agents: ['advocate', 'critic', 'security'],
      artifact: 'plan: x',
      task: 'review',
      sessionId,
      projectRoot: workRoot,
      maxRounds: 1,
      mode: 'auto',
      loadAgent: (name) => ({
        template: { name, schema: 'findings' },
        async run() { return { parsed: { findings: [], vote: 'approve' }, response: { content: '' } }; },
      }),
    });
    const v = await c.run();
    expect(v.result).toBe('approved');
    expect(v.unanimous).toBe(true);
    expect(v.deadlock).toBe(false);
  });
});

describe('Workflow 6: context compaction across phases', () => {
  it('with low context_budget, compaction triggers without crashing', async () => {
    const sessionId = newSessionId('w6');
    const orch = new Orchestrator({
      phases: [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
      ],
      sessionId,
      projectRoot: workRoot,
      config: { llm: { context_size: 32768 }, agents: { context_budget: 8000 } },
    });
    const result = await orch.run();
    expect(result.artifacts.understand).toBeTruthy();
    expect(result.artifacts.plan).toBeTruthy();
  }, 30000);
});

describe('Workflow 7: resume from checkpoint skips completed phases', () => {
  it('failure at phase 3, then resume only re-runs phase 3', async () => {
    const sessionId = newSessionId('w7');
    const callCounts = { p1: 0, p2: 0, p3: 0 };

    const phasesA = [
      { name: 'p1', run: async () => { callCounts.p1++; return { ok: 'p1' }; } },
      { name: 'p2', run: async () => { callCounts.p2++; return { ok: 'p2' }; } },
      { name: 'p3', run: async () => { callCounts.p3++; throw new Error('first run failure'); } },
    ];
    const orch1 = new Orchestrator({ phases: phasesA, sessionId, projectRoot: workRoot, config: {} });
    await expect(orch1.run()).rejects.toThrow(/first run failure/);
    expect(callCounts.p1).toBe(1);
    expect(callCounts.p2).toBe(1);
    expect(callCounts.p3).toBe(1);

    const phasesB = [
      { name: 'p1', run: async () => { callCounts.p1++; return { ok: 'should-skip' }; } },
      { name: 'p2', run: async () => { callCounts.p2++; return { ok: 'should-skip' }; } },
      { name: 'p3', run: async () => { callCounts.p3++; return { ok: 'p3-second-try' }; } },
    ];
    const orch2 = new Orchestrator({ phases: phasesB, sessionId, projectRoot: workRoot, config: {} });
    const result = await orch2.run({ resume: true });
    expect(callCounts.p1).toBe(1);
    expect(callCounts.p2).toBe(1);
    expect(callCounts.p3).toBe(2);
    expect(result.artifacts.p3.ok).toBe('p3-second-try');
  });
});

describe('Workflow 8: token tracking across full session', () => {
  it('per-session totals sum from per-phase totals which sum from per-agent totals', async () => {
    const sessionId = newSessionId('w8');
    const orch = new Orchestrator({
      phases: [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'review', run: reviewPhase },
      ],
      sessionId,
      projectRoot: workRoot,
      config: {
        llm: {},
        agents: { context_budget: 32000 },
        review: { specialists: ['critic', 'edge-case'] },
      },
    });
    await orch.run();
    const stats = getTokenMonitor().getSessionStats(sessionId);
    expect(stats).toBeTruthy();
    expect(stats.total.total).toBeGreaterThan(0);
    const phaseSum = Object.values(stats.phases).reduce((s, p) => s + p.total, 0);
    expect(phaseSum).toBe(stats.total.total);
    const agentSum = stats.agents.reduce((s, a) => s + a.total, 0);
    expect(agentSum).toBe(stats.total.total);
    expect(stats.topConsumers.length).toBeGreaterThan(0);
    expect(stats.topConsumers[0].tokens).toBeGreaterThanOrEqual(stats.topConsumers[stats.topConsumers.length - 1].tokens);
  }, 30000);
});
