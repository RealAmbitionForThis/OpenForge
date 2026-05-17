import { understandPhase } from '../phases/understand.js';
import { planPhase } from '../phases/plan.js';
import { quickPlanReviewPhase } from '../phases/plan-review.js';
import { executePhase } from '../phases/execute.js';
import { councilReviewPhase } from '../phases/council-review.js';
import { reviewPhase } from '../phases/review.js';
import { reportPhase } from '../phases/report.js';
import { cleanupPhase } from '../phases/cleanup.js';
import { chatPhase } from '../phases/chat.js';

export function pickPhases(mode) {
  switch (mode) {
    case 'chat':
      return [
        { name: 'chat', run: chatPhase },
      ];
    case 'build':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'plan-review', run: quickPlanReviewPhase },
        { name: 'execute', run: executePhase },
        { name: 'report', run: reportPhase },
        { name: 'cleanup', run: cleanupPhase },
      ];
    case 'plan':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'report', run: reportPhase },
      ];
    case 'review':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'review', run: reviewPhase },
        { name: 'report', run: reportPhase },
      ];
    case 'council':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'council', run: councilReviewPhase },
        { name: 'report', run: reportPhase },
      ];
    case 'audit':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'review', run: reviewPhase },
        { name: 'council', run: councilReviewPhase },
        { name: 'report', run: reportPhase },
      ];
    case 'goal':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'council', run: councilReviewPhase },
        { name: 'execute', run: executePhase },
        { name: 'report', run: reportPhase },
        { name: 'cleanup', run: cleanupPhase },
      ];
    default:
      return [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'execute', run: executePhase },
      ];
  }
}

export function wrapWithCtx(runFn, sharedCtx) {
  return async (ctx, emit) => runFn({ ...ctx, ...sharedCtx }, emit);
}

export function formatSummary(mode, artifacts) {
  const lines = [];
  if (artifacts.plan?.plan) {
    const steps = artifacts.plan.plan.steps || [];
    lines.push(`**Plan (${steps.length} steps)**`);
    for (const s of steps.slice(0, 8)) {
      lines.push(`- ${s.id}. ${s.description}${s.files?.length ? ` (${s.files.join(', ')})` : ''}`);
    }
  }
  if (artifacts.execute) {
    const filesChanged = artifacts.execute.filesChanged || [];
    lines.push(`\n**Executed:** ${artifacts.execute.stepsExecuted} step(s); ${filesChanged.length} file(s) changed.`);
    if (filesChanged.length) lines.push(`Files: ${filesChanged.join(', ')}`);
  }
  if (artifacts.council?.verdict) {
    const v = artifacts.council.verdict;
    lines.push(`\n**Council verdict:** ${v.result}${v.unanimous ? ' (unanimous)' : ''}`);
    if (v.changes?.length) {
      lines.push('Required changes:');
      for (const c of v.changes.slice(0, 5)) lines.push(`- ${c}`);
    }
  }
  if (artifacts.review?.findings) {
    const counts = countSeverities(artifacts.review.findings);
    lines.push(`\n**Review:** health ${artifacts.review.healthScore}/100. ${counts.critical} critical, ${counts.important} important, ${counts.minor} minor, ${counts.nit} nit.`);
  }
  if (artifacts.cleanup?.cycles) {
    const c = artifacts.cleanup;
    const lastCycle = c.cycles[c.cycles.length - 1];
    const clean = lastCycle?.actionable === 0;
    lines.push(`\n**Cleanup:** ${c.totalCycles} cycle(s).${clean ? ' Code is clean.' : ` ${lastCycle?.actionable || 0} issue(s) remaining.`}`);
  }
  if (artifacts.report?.reportPath) {
    lines.push(`\n_Full report visible in the **Report** panel on the right._`);
  }
  return lines.join('\n');
}

export function countSeverities(findings) {
  const counts = { critical: 0, important: 0, minor: 0, nit: 0 };
  for (const f of findings) counts[f.severity] = (counts[f.severity] || 0) + 1;
  return counts;
}
