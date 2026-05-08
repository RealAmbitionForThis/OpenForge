import { instantiateAgent, listTemplateNames } from '../agents/registry.js';
import { readFile } from '../tools/read-file.js';
import { getTokenMonitor } from '@openforge/agents';
import { classify, TASK_CATEGORIES } from './classify.js';

// Universal specialists that run regardless of classification — these have
// findings useful for almost any review (style, error paths).
const UNIVERSAL_SPECIALISTS = ['clean-code', 'error-handling'];

export async function reviewPhase(ctx, emit = () => {}) {
  const { config, sessionId, projectRoot, prior } = ctx;
  const target = ctx.target || ctx.message || '';
  const systemMap = prior?.understand?.systemMap || null;
  const mode = ctx.mode || 'review';

  let targetContext = '';
  if (target && /\.(js|jsx|ts|tsx|py)$/.test(target)) {
    try { targetContext = readFile({ path: target, projectRoot }); } catch {}
  }

  const tm = getTokenMonitor();

  // Decide the specialist roster.
  // - audit mode: every template that exists in the registry (the point of audit).
  // - review mode (or anything else): classify the task and use only relevant specialists,
  //   plus the UNIVERSAL_SPECIALISTS, plus config.review.specialists explicitly listed.
  let specialists;
  let classification = null;
  if (mode === 'audit') {
    specialists = listTemplateNames().filter((n) => isReviewerTemplate(n));
    emit({
      type: 'review_composition',
      mode: 'audit',
      members: specialists,
      reason: `Audit mode — running all ${specialists.length} reviewer templates.`,
    });
  } else {
    classification = await classify(target || ctx.message || '', null, { config, projectRoot, sessionId });
    const dynamicSpecs = classification.fallback ? [] : classification.specialists;
    const configured = Array.isArray(config?.review?.specialists) ? config.review.specialists : [];
    const merged = [...UNIVERSAL_SPECIALISTS, ...dynamicSpecs, ...configured];
    specialists = dedupe(merged);
    emit({
      type: 'review_composition',
      mode,
      members: specialists,
      categories: classification.categories,
      reason: classification.fallback
        ? `Classifier returned no categories — running universal + configured specialists (${specialists.length}).`
        : `${classification.reason} Plus universal: ${UNIVERSAL_SPECIALISTS.join(', ')}.`,
    });
  }

  const findings = [];
  const tokens = [];

  for (const name of specialists) {
    let agent;
    try {
      agent = instantiateAgent(name, config?.llm || {}, { projectRoot });
    } catch (err) {
      emit({ type: 'warning', subtype: 'missing_template', agent: name, message: err.message });
      continue;
    }
    emit({ type: 'agent_start', name, sessionId });
    const result = await agent.run({
      context: JSON.stringify({ systemMap, target, targetContext }, null, 2),
      task: target ? `Review ${target} from your specialist perspective.` : 'Review the system from your specialist perspective.',
      sessionId,
    });
    if (result.parsed?.findings) findings.push(...result.parsed.findings.map((f) => ({ ...f, foundBy: name })));
    if (result.usage) {
      tokens.push({ agent: name, usage: result.usage });
      tm.track(sessionId, name, 'review', result.usage);
    }
    emit({ type: 'agent_complete', name, sessionId, tokensUsed: result.usage });
  }

  emit({ type: 'agent_start', name: 'consolidator', sessionId });
  const consolidator = instantiateAgent('consolidator', config?.llm || {}, { projectRoot });
  const merged = await consolidator.run({
    context: JSON.stringify({ findings }, null, 2),
    task: 'Merge these findings, deduplicate, escalate severity, flag disputes.',
    sessionId,
  });
  if (merged.usage) tm.track(sessionId, 'consolidator', 'review', merged.usage);
  emit({ type: 'agent_complete', name: 'consolidator', sessionId, tokensUsed: merged.usage });

  const finalFindings = merged.parsed?.findings || findings;
  const healthScore = computeHealthScore(finalFindings);

  emit({ type: 'review_complete', findings: finalFindings, healthScore });
  return { findings: finalFindings, healthScore, classification, mode };
}

function computeHealthScore(findings) {
  let score = 100;
  for (const f of findings) {
    if (f.severity === 'critical') score -= 20;
    else if (f.severity === 'important') score -= 10;
    else if (f.severity === 'minor') score -= 3;
    else score -= 1;
  }
  return Math.max(0, Math.min(100, score));
}

// Identify which templates are reviewer-style (vs builder-style like coder/planner).
// All agents in TASK_CATEGORIES.*.agents qualify, plus the universal specialists.
const REVIEWER_NAMES = (() => {
  const set = new Set(UNIVERSAL_SPECIALISTS);
  for (const def of Object.values(TASK_CATEGORIES)) {
    for (const a of def.agents) set.add(a);
  }
  // Templates that are reviewers but not in any classifier category — add explicitly.
  for (const extra of ['critic', 'code-critic', 'security', 'edge-case', 'dead-code', 'log-quality', 'i18n', 'doc-drift', 'dependency-auditor', 'design-system', 'design-pattern']) {
    set.add(extra);
  }
  return set;
})();

function isReviewerTemplate(name) {
  // Anything in REVIEWER_NAMES, plus anything ending in -reviewer or -critic.
  if (REVIEWER_NAMES.has(name)) return true;
  if (name.endsWith('-reviewer') || name.endsWith('-critic')) return true;
  if (['validator', 'tester'].includes(name)) return false;
  return false;
}

function dedupe(arr) {
  const seen = new Set();
  const out = [];
  for (const v of arr) {
    if (!seen.has(v)) { seen.add(v); out.push(v); }
  }
  return out;
}
