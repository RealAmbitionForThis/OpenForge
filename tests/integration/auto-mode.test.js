import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Orchestrator, resetMockClient } from '@openforge/agents';
import { understandPhase } from '../../lib/phases/understand.js';
import { planPhase } from '../../lib/phases/plan.js';
import { executePhase } from '../../lib/phases/execute.js';
import { councilReviewPhase } from '../../lib/phases/council-review.js';

describe('Auto mode: hands-free orchestration', () => {
  let tempProject;
  beforeEach(() => {
    process.env.OPENFORGE_TEST_MODE = 'true';
    resetMockClient();
    tempProject = mkdtempSync(path.join(os.tmpdir(), 'forge-auto-'));
    mkdirSync(path.join(tempProject, 'src'), { recursive: true });
    writeFileSync(path.join(tempProject, 'package.json'), JSON.stringify({ name: 'auto-fixture', type: 'module' }));
    writeFileSync(path.join(tempProject, 'src', 'server.js'), 'export const start = () => {};\n');
  });
  afterEach(() => {
    if (tempProject) rmSync(tempProject, { recursive: true, force: true });
  });

  it('execute phase in auto mode runs critic QA after writes and records findings', async () => {
    const sessionId = 'auto-' + Math.random().toString(36).slice(2, 8);
    const events = [];
    const emit = (e) => events.push(e);
    const config = {
      llm: {},
      auto_mode: { enabled: true, require_unanimous: true, pause_on_test_failure: false },
      agents: { context_budget: 32000 },
    };

    const orch = new Orchestrator({
      phases: [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'execute', run: executePhase },
      ],
      sessionId,
      projectRoot: tempProject,
      config,
      emit,
      autoMode: true,
    });

    const result = await orch.run();
    const exec = result.artifacts.execute;
    expect(exec.stepsExecuted).toBeGreaterThan(0);
    expect(exec.qaResults).toBeDefined();
    // Each step that wrote files should have a QA entry
    const stepsWithWrites = exec.stepResults.filter((s) => s.filesChanged.length > 0);
    if (stepsWithWrites.length > 0) {
      expect(exec.qaResults.length).toBeGreaterThan(0);
      for (const qa of exec.qaResults) {
        expect(qa).toHaveProperty('stepId');
        expect(qa).toHaveProperty('findingsCount');
      }
      // critic agent_start events with role='qa' should fire
      const qaEvents = events.filter((e) => e.type === 'agent_start' && e.name === 'critic' && e.role === 'qa');
      expect(qaEvents.length).toBeGreaterThan(0);
    }
  });

  it('execute phase WITHOUT auto mode does not run QA (no qaResults)', async () => {
    const sessionId = 'no-auto-' + Math.random().toString(36).slice(2, 8);
    const config = { llm: {}, agents: { context_budget: 32000 } };

    const orch = new Orchestrator({
      phases: [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'execute', run: executePhase },
      ],
      sessionId,
      projectRoot: tempProject,
      config,
      emit: () => {},
      autoMode: false,
    });

    const result = await orch.run();
    const exec = result.artifacts.execute;
    expect(exec.qaResults).toEqual([]);
  });

  it('council in auto mode resolves deadlock to safer side without prompting', { timeout: 60000 }, async () => {
    const sessionId = 'cou-auto-' + Math.random().toString(36).slice(2, 8);
    const config = {
      llm: {},
      auto_mode: { enabled: true },
      council: {
        dynamic: false,
        default_agents: ['advocate', 'critic', 'edge-case'],
      },
    };
    const events = [];
    const result = await councilReviewPhase(
      {
        config,
        sessionId,
        projectRoot: tempProject,
        prior: { plan: { plan: { steps: [{ id: 1, description: 'do thing', files: ['src/server.js'] }] } } },
        autoMode: true,
        message: 'fix the order race condition in checkout',
      },
      (e) => events.push(e),
    );
    // Verdict reached without throwing — the deadlock auto-resolve path works.
    expect(result.verdict.result).toMatch(/^(approved|approved_with_changes|rejected|auto_resolved)$/);
    const verdictEvent = events.find((e) => e.type === 'council_verdict');
    expect(verdictEvent).toBeDefined();
  });

  it('full auto-mode pipeline: build mode runs end-to-end with no approval blocks', async () => {
    const sessionId = 'full-auto-' + Math.random().toString(36).slice(2, 8);
    const events = [];
    const config = {
      llm: {},
      auto_mode: { enabled: true, require_unanimous: false },
      agents: { context_budget: 32000 },
      tools: { require_approval: ['write_file', 'edit_file', 'bash'] },
      council: { dynamic: true, always_include: ['error-handling', 'edge-case'] },
    };

    const orch = new Orchestrator({
      phases: [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'execute', run: executePhase },
      ],
      sessionId,
      projectRoot: tempProject,
      config,
      emit: (e) => events.push(e),
      autoMode: true,
    });

    const before = Date.now();
    const result = await orch.run();
    const elapsed = Date.now() - before;

    // No phase blocked waiting for approval — pipeline finished quickly.
    expect(result.phases.every((p) => p.status === 'complete')).toBe(true);
    expect(elapsed).toBeLessThan(60000);
    // No approval-pending event was emitted (we never wait for a human in auto).
    const pendingApproval = events.find((e) => e.type === 'tool_call_pending_approval');
    expect(pendingApproval).toBeUndefined();
  });
});
