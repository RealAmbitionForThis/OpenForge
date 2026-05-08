import { Council } from '@openforge/agents';
import { instantiateAgent } from '../agents/registry.js';
import { classify, composeCouncil } from './classify.js';

export async function councilReviewPhase(ctx, emit = () => {}) {
  const { config, sessionId, projectRoot, prior } = ctx;
  const plan = prior?.plan?.plan || ctx.plan;
  const artifact = JSON.stringify(plan, null, 2);

  // Mode resolution priority: explicit ctx > config.auto_mode > 'interactive'
  const mode =
    ctx.councilMode ||
    (ctx.autoMode || config?.auto_mode?.enabled ? 'auto' : 'interactive');

  // Classify the task to seat relevant specialists. The user's message + the
  // plan are both fed in so a "fix race condition in checkout" message and a
  // plan touching auth.js both contribute keywords.
  const message = ctx.message || ctx.goal || ctx.target || '';
  const classification = await classify(message, plan, { config, projectRoot, sessionId });
  const composition = composeCouncil(classification, config);

  let agentNames = ctx.councilAgents || composition.agents;
  // Filter to agents the registry can actually instantiate. A misspelled
  // template in the override list shouldn't blow up the whole council.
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
    // Last-resort: ensure at least 2 voters or Council will throw.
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

  const council = new Council({
    agents: agentNames,
    artifact,
    task: 'Review this implementation plan. Identify gaps, risks, and missing edge cases.',
    config,
    projectRoot,
    sessionId,
    // Convergence-driven debate: run until consensus or the configured hard
    // cap (default 20), not a fixed 3-round limit.
    maxRounds: ctx.councilMaxRounds || config?.council?.max_rounds || 20,
    staleThreshold: config?.council?.stale_threshold,
    mode,
    loadAgent: (name) => instantiateAgent(name, config?.llm || {}, { projectRoot }),
    emit,
  });

  const verdict = await council.run();
  return { verdict, classification, composition: { agents: agentNames, categories: composition.categories } };
}
