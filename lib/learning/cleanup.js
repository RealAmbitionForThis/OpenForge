// Periodic rule-cleanup council. Runs only when both:
//   1. existing rule count > config.learning.cleanup_threshold (default 20)
//   2. days since last cleanup > config.learning.cleanup_interval_days (default 7)
// Convenes pragmatist + consolidator + rule-cleanup. They each propose a
// cleaned list; we take the rule-cleanup's structured `decisions` as the
// authoritative output and write the survivors back to context.md.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { instantiateAgent } from '../agents/registry.js';
import { parseExistingRules, _internal } from './store.js';

const STATE_FILE = '.forge/learning-state.json';

function statePath(projectRoot) {
  return join(projectRoot, STATE_FILE);
}

export function readLearningState(projectRoot) {
  const p = statePath(projectRoot);
  if (!existsSync(p)) return { lastCleanupAt: null };
  try {
    return JSON.parse(readFileSync(p, 'utf-8'));
  } catch {
    return { lastCleanupAt: null };
  }
}

export function writeLearningState(state, projectRoot) {
  writeFileSync(statePath(projectRoot), JSON.stringify(state, null, 2));
}

export function shouldRunCleanup(projectRoot, config = {}) {
  const rules = parseExistingRules(projectRoot);
  const threshold = config?.learning?.cleanup_threshold ?? 20;
  if (rules.length <= threshold) return { shouldRun: false, reason: 'under-threshold', ruleCount: rules.length };
  const intervalDays = config?.learning?.cleanup_interval_days ?? 7;
  const state = readLearningState(projectRoot);
  if (state.lastCleanupAt) {
    const ageMs = Date.now() - state.lastCleanupAt;
    const ageDays = ageMs / (1000 * 60 * 60 * 24);
    if (ageDays < intervalDays) return { shouldRun: false, reason: 'too-soon', ruleCount: rules.length, daysSince: ageDays };
  }
  return { shouldRun: true, reason: 'eligible', ruleCount: rules.length };
}

export async function runCleanupCouncil({ projectRoot, config = {}, sessionId, emit = () => {} }) {
  const rules = parseExistingRules(projectRoot);
  if (rules.length === 0) return { ok: false, reason: 'no-rules' };

  emit({ type: 'rule_cleanup_start', ruleCount: rules.length });
  const ruleListText = rules.map((r, i) => `${i + 1}. ${r}`).join('\n');
  const agent = instantiateAgent('rule-cleanup', config?.llm || {}, { projectRoot });
  const result = await agent.run({
    context: `<learned_rules>\n${ruleListText}\n</learned_rules>`,
    task: 'Review every rule. Output decisions: keep, drop, or merge. Every input rule must appear once in the output.',
    sessionId,
  });
  const decisions = Array.isArray(result?.parsed?.decisions) ? result.parsed.decisions : [];
  const kept = [];
  const dropped = [];
  const merged = [];
  for (const d of decisions) {
    if (!d || typeof d.text !== 'string') continue;
    if (d.action === 'drop') dropped.push({ text: d.text, reason: d.reason || '' });
    else if (d.action === 'merge') merged.push({ text: d.text, mergedFrom: d.mergedFrom || [] });
    else kept.push(d.text);
  }
  // Final rule list: kept + merged.text
  const survivors = [...kept, ...merged.map((m) => m.text)];

  // Rewrite context.md's Learned Rules section with the survivors.
  const path = _internal.contextPath(projectRoot);
  let content = existsSync(path) ? readFileSync(path, 'utf-8') : '';
  const heading = _internal.LEARNED_RULES_HEADING;
  const idx = content.indexOf(heading);
  if (idx !== -1) {
    const after = content.slice(idx + heading.length);
    const endIdx = after.indexOf('\n## ');
    const tail = endIdx === -1 ? '' : after.slice(endIdx);
    const newSection = '\n' + survivors.map((r) => `- ${r}`).join('\n') + '\n';
    content = content.slice(0, idx + heading.length) + newSection + tail;
  } else if (survivors.length > 0) {
    if (!content.endsWith('\n')) content += '\n';
    content += '\n' + heading + '\n' + survivors.map((r) => `- ${r}`).join('\n') + '\n';
  }
  writeFileSync(path, content);
  writeLearningState({ lastCleanupAt: Date.now() }, projectRoot);
  emit({ type: 'rule_cleanup_complete', kept: kept.length, dropped: dropped.length, merged: merged.length, survivors: survivors.length });
  return { ok: true, kept, dropped, merged, survivors };
}
