import { Council } from '@openforge/agents';
import { instantiateAgent } from '../agents/registry.js';
import { classify, composeCouncil } from './classify.js';
import { executeTool, getToolSchemas, COUNCIL_TOOL_NAMES } from '../tools/registry.js';
import { appendSpecialistStats } from '../learning/specialist-stats.js';

export async function councilReviewPhase(ctx, emit = () => {}) {
  const { config, sessionId, projectRoot, prior } = ctx;
  const plan = prior?.plan?.plan || ctx.plan;
  const sessionState = prior?.understand?.sessionState || null;
  const compactState = sessionState
    ? { subsystems: sessionState.subsystems, entryPoints: sessionState.entryPoints,
        fileCount: Object.keys(sessionState.fileMap).length }
    : null;
  const artifact = JSON.stringify({
    plan,
    ...(compactState ? { projectStructure: compactState } : {}),
  }, null, 2);

  const mode =
    ctx.councilMode ||
    (ctx.autoMode || config?.auto_mode?.enabled ? 'auto' : 'interactive');

  const message = ctx.message || ctx.goal || ctx.target || '';
  const classification = await classify(message, plan, { config, projectRoot, sessionId, sessionState });
  const composition = composeCouncil(classification, config);

  let agentNames = ctx.councilAgents || composition.agents;
  agentNames = agentNames.filter((name) => {
    try {
      instantiateAgent(name, config?.llm || {}, { projectRoot });
      return true;
    } catch {
      emit({ type: 'warning', subtype: 'missing_template', agent: name, message: `template "${name}" not found, dropping from council` });
      return false;
    }
  });

  if (agentNames.length < 2) {
    for (const fallback of ['advocate', 'critic']) {
      if (!agentNames.includes(fallback)) agentNames.push(fallback);
    }
  }

  emit({
    type: 'council_composition',
    categories: composition.categories,
    members: agentNames,
    reason: composition.reason,
    fallback: classification.fallback,
  });

  const councilTools = getToolSchemas(COUNCIL_TOOL_NAMES);
  const councilExecuteTool = async ({ name, args }) => {
    return await executeTool({ name, args, projectRoot, sessionId, config, agent: 'council' });
  };

  const council = new Council({
    agents: agentNames,
    artifact,
    task: 'Review this implementation plan. Identify gaps, risks, and missing edge cases.',
    config,
    projectRoot,
    sessionId,
    maxRounds: ctx.councilMaxRounds || config?.council?.max_rounds || 20,
    staleThreshold: config?.council?.stale_threshold,
    mode,
    loadAgent: (name) => instantiateAgent(name, config?.llm || {}, { projectRoot }),
    emit,
    tools: councilTools,
    executeTool: councilExecuteTool,
  });

  const verdict = await council.run();

  try {
    appendSpecialistStats({
      projectRoot,
      stats: {
        sessionId,
        seated: agentNames,
        categories: (classification.categories || []).map(c => c.name),
        verdict: verdict?.result || null,
      },
    });
  } catch {
    // Stats persistence is best-effort — never block the verdict on a write failure.
  }

  return { verdict, classification, composition: { agents: agentNames, categories: composition.categories } };
}
