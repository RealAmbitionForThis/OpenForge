import { instantiateAgent } from '../agents/registry.js';
import { getTokenMonitor } from '@openforge/agents';
import { selectCodingMode } from './classify.js';

export async function planPhase(ctx, emit = () => {}) {
  const { config, sessionId, projectRoot, prior } = ctx;
  const goal = ctx.goal || ctx.message || 'Add the requested change.';
  const systemMap = prior?.understand?.systemMap || null;

  const sessionState = prior?.understand?.sessionState || null;
  const compactState = sessionState
    ? { subsystems: sessionState.subsystems, entryPoints: sessionState.entryPoints,
        fileCount: Object.keys(sessionState.fileMap).length }
    : null;

  emit({ type: 'agent_start', name: 'planner', sessionId });
  const context = JSON.stringify({
    systemMap, goal,
    ...(compactState ? { projectStructure: compactState } : {}),
  }, null, 2);
  const agent = instantiateAgent('planner', config?.llm || {}, { projectRoot });
  const result = await agent.run({
    context,
    task: `Decompose this goal into ordered steps: ${goal}`,
    sessionId,
    stream: true,
    onToken: (content, source) => emit({ type: 'token', content, source: source || 'content' }),
  });
  if (result.usage) getTokenMonitor().track(sessionId, 'planner', 'plan', result.usage);
  emit({ type: 'agent_complete', name: 'planner', sessionId, tokensUsed: result.usage });

  const plan = result.parsed || { steps: [], estimatedFiles: 0, affectedSubsystems: [] };
  emit({ type: 'plan_ready', steps: plan.steps, affectedSubsystems: plan.affectedSubsystems || [] });

  // Pick a coding mode now that we know the plan + affected files. The chat
  // route's wrapWithCtx merges this back in via ctx.prior.plan so the execute
  // phase reads it. User override (sidebar / /mode) wins downstream.
  const affectedFiles = (plan.steps || []).flatMap((s) => s.files || []);
  const modePick = await selectCodingMode(goal, plan, {
    config, projectRoot, sessionId, files: affectedFiles,
  });
  emit({ type: 'mode_selected', mode: modePick.mode, reason: modePick.reason, fallback: modePick.fallback });

  return { plan, rawAgentUsage: result.usage, codingMode: modePick.mode, codingModeReason: modePick.reason };
}
