import { instantiateAgent } from '../agents/registry.js';
import { getTokenMonitor, drainSteerMessages } from '@openforge/agents';

export async function quickPlanReviewPhase(ctx, emit = () => {}) {
  const { config, sessionId, projectRoot, prior, autoMode } = ctx;
  const plan = prior?.plan?.plan || ctx.plan;

  if (!plan?.steps || plan.steps.length === 0) {
    return { approved: true, skipped: 'no-plan' };
  }

  if (config?.execute?.review_plan_first === false) {
    return { approved: true, skipped: 'disabled' };
  }

  if (!autoMode) {
    emit({ type: 'plan_approval_required', sessionId, plan });
    const decision = await waitForPlanApproval(sessionId, emit);
    if (decision === 'reject') {
      return { approved: false, skipped: 'user-rejected' };
    }
  }

  const artifact = JSON.stringify(plan, null, 2);
  const tm = getTokenMonitor();

  emit({ type: 'agent_start', name: 'advocate', sessionId, role: 'plan-review' });
  const advocate = instantiateAgent('advocate', config?.llm || {}, { projectRoot });
  const advocateResult = await advocate.run({
    context: artifact,
    task: 'Defend this plan. Explain why the steps are correct, complete, and in the right order.',
    sessionId,
    stream: true,
    onToken: (tok) => emit({ type: 'token', content: tok, source: 'content' }),
  });
  if (advocateResult.usage) tm.track(sessionId, 'advocate', 'plan-review', advocateResult.usage);
  emit({ type: 'agent_complete', name: 'advocate', sessionId, role: 'plan-review', tokensUsed: advocateResult.usage });

  emit({ type: 'agent_start', name: 'critic', sessionId, role: 'plan-review' });
  const critic = instantiateAgent('critic', config?.llm || {}, { projectRoot });
  const criticResult = await critic.run({
    context: JSON.stringify({
      plan,
      advocateDefense: advocateResult.content,
    }, null, 2),
    task: 'Attack this plan. Find fatal issues: wrong APIs, impossible dependencies, fabricated paths, missing steps, wrong order. If you find no fatal issues, say so.',
    sessionId,
    stream: true,
    onToken: (tok) => emit({ type: 'token', content: tok, source: 'content' }),
  });
  if (criticResult.usage) tm.track(sessionId, 'critic', 'plan-review', criticResult.usage);
  emit({ type: 'agent_complete', name: 'critic', sessionId, role: 'plan-review', tokensUsed: criticResult.usage });

  const findings = criticResult.parsed?.findings || [];
  const critical = findings.filter(f => f.severity === 'critical');
  const approved = critical.length === 0;

  emit({
    type: 'plan_review_complete',
    approved,
    criticalIssues: critical.length,
    totalFindings: findings.length,
  });

  return {
    approved,
    findings,
    advocateSummary: advocateResult.content,
    criticSummary: criticResult.content,
  };
}

async function waitForPlanApproval(sessionId, emit, timeoutMs = 300000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const messages = drainSteerMessages(sessionId);
    for (const msg of messages) {
      const lower = (typeof msg === 'string' ? msg : '').toLowerCase().trim();
      if (lower === 'approve' || lower === 'yes' || lower === 'lgtm') return 'approve';
      if (lower === 'reject' || lower === 'no' || lower === 'stop') return 'reject';
    }
    await new Promise(r => setTimeout(r, 1000));
  }
  emit({ type: 'warning', subtype: 'plan_approval_timeout', message: 'Plan approval timed out — auto-approving.' });
  return 'approve';
}
