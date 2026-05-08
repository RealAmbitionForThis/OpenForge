import { getProjectRoot } from '../../../lib/project-root.js';
import { getConfig } from '../../../lib/config/loader.js';
import { parseExistingRules, removeRule, clearAllRules } from '../../../lib/learning/store.js';
import { listPendingRules, dismissPendingRule } from '../../../lib/learning/runtime.js';
import { runCleanupCouncil, shouldRunCleanup } from '../../../lib/learning/cleanup.js';
import { buildLearnedRulesContext } from '../../../lib/learning/inject.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const projectRoot = getProjectRoot();
  const config = getConfig();
  const rules = parseExistingRules(projectRoot);
  const ctx = buildLearnedRulesContext(projectRoot, {
    softCap: config?.learning?.soft_context_token_cap || 500,
  });
  const cleanup = shouldRunCleanup(projectRoot, config);
  return Response.json({
    rules,
    pending: listPendingRules().map((p) => ({ rule: p.rule, sessionId: p.sessionId })),
    contextTokens: ctx.tokens,
    softCap: ctx.softCap,
    overflow: ctx.overflow,
    cleanupEligible: cleanup.shouldRun,
    cleanupReason: cleanup.reason,
  });
}

export async function DELETE(request) {
  let body = {};
  try { body = await request.json(); } catch {}
  const { rule, all = false, dismissPending = false } = body;
  const projectRoot = getProjectRoot();

  if (dismissPending && rule) {
    const ok = dismissPendingRule(rule);
    return Response.json({ ok, mode: 'dismiss-pending' });
  }
  if (all) {
    const ok = clearAllRules(projectRoot);
    return Response.json({ ok, mode: 'clear-all' });
  }
  if (!rule) {
    return Response.json({ error: 'rule, all, or dismissPending required' }, { status: 400 });
  }
  const ok = removeRule(rule, projectRoot);
  return Response.json({ ok, mode: 'remove' });
}

export async function POST(request) {
  // Used to manually trigger the cleanup council from the settings UI.
  let body = {};
  try { body = await request.json(); } catch {}
  if (body.action !== 'cleanup') {
    return Response.json({ error: 'unknown action; use { action: "cleanup" }' }, { status: 400 });
  }
  const projectRoot = getProjectRoot();
  const config = getConfig();
  const sessionId = body.sessionId || `cleanup-${Date.now()}`;
  const result = await runCleanupCouncil({ projectRoot, config, sessionId });
  return Response.json(result);
}
