import { agenticLoop, getClient, mechanicalCompact, getTokenMonitor } from '@openforge/agents';
import { instantiateAgent } from '../agents/registry.js';
import { councilReviewPhase } from './council-review.js';
import { executeTool, getToolSchemas, TOOL_NAMES } from '../tools/registry.js';

const MAX_CLEANUP_CYCLES = 3;
const CLEANUP_SPECIALISTS = [
  'clean-code',
  'security',
  'error-handling',
  'edge-case',
  'deduplicator',
];

export async function cleanupPhase(ctx, emit = () => {}) {
  const { config, sessionId, projectRoot, prior, abortSignal } = ctx;
  const filesChanged = prior?.execute?.filesChanged || [];

  if (filesChanged.length === 0) {
    emit({ type: 'phase', name: 'cleanup', status: 'skipped', reason: 'no files changed' });
    return { cycles: 0, skipped: true };
  }

  const tm = getTokenMonitor();
  const cycles = [];

  for (let cycle = 1; cycle <= MAX_CLEANUP_CYCLES; cycle++) {
    if (abortSignal?.aborted) break;

    emit({ type: 'cleanup_cycle', cycle, maxCycles: MAX_CLEANUP_CYCLES });

    const findings = await runReviewSweep({
      filesChanged, config, sessionId, projectRoot, emit, tm, cycle,
    });

    const actionable = findings.filter(
      (f) => f.severity === 'critical' || f.severity === 'important',
    );

    emit({
      type: 'cleanup_review_done',
      cycle,
      total: findings.length,
      actionable: actionable.length,
    });

    if (actionable.length === 0) {
      emit({ type: 'cleanup_clean', cycle });
      cycles.push({ cycle, findings: findings.length, actionable: 0, fixed: true });
      break;
    }

    const fixPlan = await buildFixPlan({
      findings: actionable, config, sessionId, projectRoot, emit, tm,
    });

    if (!fixPlan || fixPlan.steps.length === 0) {
      cycles.push({ cycle, findings: findings.length, actionable: actionable.length, fixed: false, reason: 'planner returned no steps' });
      break;
    }

    const verdict = await runCouncilOnFixPlan({
      fixPlan, findings: actionable, config, sessionId, projectRoot, emit, ctx,
    });

    if (verdict?.result === 'rejected') {
      emit({ type: 'cleanup_council_rejected', cycle });
      cycles.push({ cycle, findings: findings.length, actionable: actionable.length, fixed: false, reason: 'council rejected' });
      break;
    }

    const changes = verdict?.changes || [];
    const stepsToExecute = applyCouncilChanges(fixPlan.steps, changes);

    await executeFixSteps({
      steps: stepsToExecute, config, sessionId, projectRoot, abortSignal, emit, tm,
    });

    cycles.push({ cycle, findings: findings.length, actionable: actionable.length, fixed: true });
  }

  return { cycles, totalCycles: cycles.length };
}

async function runReviewSweep({ filesChanged, config, sessionId, projectRoot, emit, tm, cycle }) {
  emit({ type: 'phase', name: `cleanup:review`, status: 'in_progress' });

  const findings = [];

  for (const name of CLEANUP_SPECIALISTS) {
    let agent;
    try {
      agent = instantiateAgent(name, config?.llm || {}, { projectRoot });
    } catch {
      continue;
    }
    emit({ type: 'agent_start', name, sessionId, role: 'cleanup-review' });
    const result = await agent.run({
      context: JSON.stringify({ filesChanged, cycle }, null, 2),
      task: `Review these files from your specialist perspective. Focus on issues in the actual code, not hypotheticals. Files: ${filesChanged.join(', ')}`,
      sessionId,
    });
    if (result.parsed?.findings) {
      findings.push(...result.parsed.findings.map((f) => ({ ...f, foundBy: name })));
    }
    if (result.usage) tm.track(sessionId, name, 'cleanup-review', result.usage);
    emit({ type: 'agent_complete', name, sessionId, role: 'cleanup-review', tokensUsed: result.usage });
  }

  emit({ type: 'phase', name: `cleanup:review`, status: 'complete' });
  return findings;
}

async function buildFixPlan({ findings, config, sessionId, projectRoot, emit, tm }) {
  emit({ type: 'phase', name: 'cleanup:plan', status: 'in_progress' });
  emit({ type: 'agent_start', name: 'planner', sessionId, role: 'cleanup-plan' });

  const planner = instantiateAgent('planner', config?.llm || {}, { projectRoot });
  const result = await planner.run({
    context: JSON.stringify({ findings }, null, 2),
    task: 'Create a minimal implementation plan to fix these findings. Each step should target one file. Only fix critical and important issues — skip nits and minor issues. Keep changes surgical.',
    sessionId,
  });

  if (result.usage) tm.track(sessionId, 'planner', 'cleanup-plan', result.usage);
  emit({ type: 'agent_complete', name: 'planner', sessionId, role: 'cleanup-plan', tokensUsed: result.usage });
  emit({ type: 'phase', name: 'cleanup:plan', status: 'complete' });

  return result.parsed;
}

async function runCouncilOnFixPlan({ fixPlan, findings, config, sessionId, projectRoot, emit, ctx }) {
  emit({ type: 'phase', name: 'cleanup:council', status: 'in_progress' });

  const councilCtx = {
    ...ctx,
    config,
    sessionId,
    projectRoot,
    plan: fixPlan,
    prior: { plan: { plan: fixPlan } },
    councilAgents: ['advocate', 'critic', 'edge-case'],
    councilMaxRounds: 5,
    councilMode: ctx.autoMode ? 'auto' : 'interactive',
  };

  const result = await councilReviewPhase(councilCtx, emit);
  emit({ type: 'phase', name: 'cleanup:council', status: 'complete' });
  return result?.verdict;
}

function applyCouncilChanges(steps, changes) {
  if (!changes || changes.length === 0) return steps;
  return steps.map((step) => {
    const relevant = changes.filter((c) =>
      step.files?.some((f) => c.toLowerCase().includes(f.toLowerCase())) ||
      c.toLowerCase().includes(step.id?.toLowerCase?.() || ''),
    );
    if (relevant.length > 0) {
      return { ...step, description: `${step.description}\n\nCouncil notes: ${relevant.join('; ')}` };
    }
    return step;
  });
}

async function executeFixSteps({ steps, config, sessionId, projectRoot, abortSignal, emit, tm }) {
  emit({ type: 'phase', name: 'cleanup:execute', status: 'in_progress' });

  const client = getClient(config);
  const toolSchemas = getToolSchemas(TOOL_NAMES);
  const summarizer = async (msgs) => mechanicalCompact(msgs);
  const coder = instantiateAgent('coder', config?.llm || {}, { projectRoot });

  for (const step of steps) {
    if (abortSignal?.aborted) break;

    emit({ type: 'agent_start', name: 'coder', sessionId, role: 'cleanup-fix', step: step.id });

    const systemPrompt = coder.buildSystemPrompt({
      context: JSON.stringify({ step, files: step.files }),
      task: step.description,
    });
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Fix this issue: ${step.description}\n\nTarget files: ${(step.files || []).join(', ')}` },
    ];

    const result = await agenticLoop({
      client,
      agent: coder,
      messages,
      tools: toolSchemas,
      sessionId,
      abortSignal,
      contextBudget: config?.agents?.context_budget || 32000,
      summarizer,
      executeTool: async ({ name, args }) => {
        return await executeTool({ name, args, projectRoot, sessionId, config, agent: 'coder' });
      },
      emit,
    });

    if (result.usage) tm.track(sessionId, 'coder', 'cleanup-fix', result.usage);
    emit({ type: 'agent_complete', name: 'coder', sessionId, role: 'cleanup-fix', step: step.id, tokensUsed: result.usage });
  }

  emit({ type: 'phase', name: 'cleanup:execute', status: 'complete' });
}
