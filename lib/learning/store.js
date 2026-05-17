import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSystemUser } from '../prompt/build-messages.js';

const LEARNED_RULES_HEADING = '## Learned Rules';
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'do', 'does', 'did',
  'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'it', 'this', 'that', 'not',
  'and', 'or', 'but', 'we', 'you', 'i', 'use', 'using', 'used',
]);

function contextPath(projectRoot) {
  return join(projectRoot, '.forge', 'context.md');
}

function readContextFile(projectRoot) {
  const p = contextPath(projectRoot);
  if (!existsSync(p)) return null;
  return readFileSync(p, 'utf-8');
}

export function parseExistingRules(projectRoot) {
  const content = readContextFile(projectRoot);
  if (!content) return [];
  const idx = content.indexOf(LEARNED_RULES_HEADING);
  if (idx === -1) return [];
  const after = content.slice(idx + LEARNED_RULES_HEADING.length);
  // Section runs until the next ## heading or EOF.
  const endIdx = after.indexOf('\n## ');
  const section = endIdx === -1 ? after : after.slice(0, endIdx);
  const rules = [];
  for (const rawLine of section.split('\n')) {
    const line = rawLine.trim();
    if (!line.startsWith('- ')) continue;
    const rule = line.slice(2).trim();
    if (rule) rules.push(rule);
  }
  return rules;
}

export function extractKeyTerms(text) {
  const lower = String(text || '').toLowerCase();
  return lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

// Returns true if the candidate matches an existing rule semantically (>=80%
// shared key terms) or exactly. Identifier-like terms (function names) get
// extra weight by sheer presence.
export function isDuplicate(candidate, existingRules) {
  if (!candidate) return true;
  const cLower = candidate.toLowerCase().trim();
  for (const e of existingRules) {
    const eLower = e.toLowerCase().trim();
    if (cLower === eLower) return true;
    const cTerms = extractKeyTerms(cLower);
    const eTerms = extractKeyTerms(eLower);
    const overlap = cTerms.filter((t) => eTerms.includes(t)).length;
    const maxLen = Math.max(cTerms.length, eTerms.length);
    if (maxLen > 0 && overlap / maxLen > 0.8) return true;
  }
  return false;
}

export async function checkRuleConflict({ newRule, existingRules, client }) {
  if (!client || existingRules.length === 0) return { conflict: false };
  try {
    const result = await client.chat(buildSystemUser(
      'Check if a new rule contradicts existing rules. Output JSON: { "conflict": true/false, "conflictsWith": "text or null", "recommendation": "keep_new"|"keep_old"|"merge" }',
      `Existing:\n${existingRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n\nNew: ${newRule}`,
    ), { max_tokens: 256, temperature: 0.1 });
    const text = result.content || '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { conflict: false };
    return JSON.parse(jsonMatch[0]);
  } catch {
    return { conflict: false };
  }
}

export function appendRule(rule, projectRoot) {
  if (!rule) return { ok: false, reason: 'empty-rule' };
  const p = contextPath(projectRoot);
  if (!existsSync(p)) return { ok: false, reason: 'no-context-md' };

  let content = readFileSync(p, 'utf-8');
  const existing = parseExistingRules(projectRoot);
  if (isDuplicate(rule, existing)) return { ok: false, reason: 'duplicate' };

  if (!content.includes(LEARNED_RULES_HEADING)) {
    if (!content.endsWith('\n')) content += '\n';
    content += '\n' + LEARNED_RULES_HEADING + '\n';
  }

  // Insert the new rule directly after the heading. New rules surface first
  // — that's deliberate; a freshly-corrected rule is more likely relevant
  // than something from three sessions ago.
  const headingIdx = content.indexOf(LEARNED_RULES_HEADING);
  const insertPoint = headingIdx + LEARNED_RULES_HEADING.length;
  const before = content.slice(0, insertPoint);
  const after = content.slice(insertPoint);
  const sep = after.startsWith('\n') ? '' : '\n';
  content = `${before}${sep}\n- ${rule}${after}`;
  writeFileSync(p, content);
  return { ok: true, reason: 'appended' };
}

// Remove the first matching rule. Returns true if removed.
export function removeRule(rule, projectRoot) {
  const p = contextPath(projectRoot);
  if (!existsSync(p)) return false;
  let content = readFileSync(p, 'utf-8');
  const idx = content.indexOf(LEARNED_RULES_HEADING);
  if (idx === -1) return false;
  const before = content.slice(0, idx);
  const after = content.slice(idx);
  const lines = after.split('\n');
  const target = `- ${rule}`;
  let removedIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === target) { removedIndex = i; break; }
  }
  if (removedIndex === -1) return false;
  lines.splice(removedIndex, 1);
  content = before + lines.join('\n');
  writeFileSync(p, content);
  return true;
}

export function clearAllRules(projectRoot) {
  const p = contextPath(projectRoot);
  if (!existsSync(p)) return false;
  let content = readFileSync(p, 'utf-8');
  const idx = content.indexOf(LEARNED_RULES_HEADING);
  if (idx === -1) return false;
  const before = content.slice(0, idx);
  const after = content.slice(idx);
  const endIdx = after.indexOf('\n## ', LEARNED_RULES_HEADING.length);
  const remainder = endIdx === -1 ? '' : after.slice(endIdx + 1);
  content = before + remainder;
  writeFileSync(p, content);
  return true;
}

export const _internal = { LEARNED_RULES_HEADING, contextPath };
