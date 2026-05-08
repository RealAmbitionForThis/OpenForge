// Glue between the chat route and the learning pipeline. Detects, extracts,
// dedups, schedules auto-accept. Pending rules live in a globalThis singleton
// keyed by rule text so the dismiss API route can cancel them. Auto-accept is
// non-blocking — the chat handler doesn't await this.
import { isCorrection } from './detect.js';
import { extractRule } from './extract.js';
import { appendRule, parseExistingRules, isDuplicate } from './store.js';

const PENDING_KEY = '__openforgePendingRules';

function pending() {
  if (!globalThis[PENDING_KEY]) globalThis[PENDING_KEY] = new Map();
  return globalThis[PENDING_KEY];
}

export function listPendingRules() {
  return [...pending().values()];
}

export function dismissPendingRule(rule) {
  const map = pending();
  const entry = map.get(rule);
  if (!entry) return false;
  clearTimeout(entry.timer);
  map.delete(rule);
  return true;
}

export async function detectAndLearn({
  userMessage,
  previousAssistantMessage,
  sessionId,
  config = {},
  projectRoot,
  emit = () => {},
}) {
  if (config?.learning?.enabled === false) return { ok: false, reason: 'disabled' };
  if (!isCorrection(userMessage, previousAssistantMessage)) return { ok: false, reason: 'not-correction' };

  const rule = await extractRule({
    userMessage,
    previousAssistantMessage,
    config,
    projectRoot,
    sessionId,
  });
  if (!rule) return { ok: false, reason: 'no-rule-extracted' };

  const existing = parseExistingRules(projectRoot);
  if (isDuplicate(rule, existing)) {
    emit({ type: 'rule_learned', rule, status: 'duplicate' });
    return { ok: false, reason: 'duplicate' };
  }

  emit({ type: 'rule_learned', rule, status: 'pending', sessionId });

  const seconds = config?.learning?.auto_accept_seconds ?? 10;
  const map = pending();
  // Replace any prior pending entry for the same rule (idempotent).
  if (map.has(rule)) clearTimeout(map.get(rule).timer);

  const timer = setTimeout(() => {
    if (!map.has(rule)) return; // dismissed
    const result = appendRule(rule, projectRoot);
    map.delete(rule);
    emit({
      type: 'rule_learned',
      rule,
      status: result.ok ? 'accepted' : `skipped:${result.reason}`,
      sessionId,
    });
  }, Math.max(0, seconds) * 1000);
  // Don't keep the Node process alive just for this timer.
  if (typeof timer.unref === 'function') timer.unref();
  map.set(rule, { rule, sessionId, timer });

  return { ok: true, rule, autoAcceptInSec: seconds };
}
