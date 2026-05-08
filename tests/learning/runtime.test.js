// End-to-end correction-detection + extraction + auto-accept-timer flow.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import '../setup.js';
import { getMockClient } from '@openforge/agents';
import { detectAndLearn, dismissPendingRule, listPendingRules } from '../../lib/learning/runtime.js';
import { extractRule } from '../../lib/learning/extract.js';
import { parseExistingRules } from '../../lib/learning/store.js';
import { buildLearnedRulesContext, SOFT_CONTEXT_TOKEN_CAP } from '../../lib/learning/inject.js';

let tmp;
let mock;

beforeEach(() => {
  tmp = path.join(os.tmpdir(), 'openforge-runtime-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(path.join(tmp, '.forge'), { recursive: true });
  writeFileSync(path.join(tmp, '.forge', 'context.md'), '# Project notes\n');
  mock = getMockClient();
  mock.clearOverrides();
});
afterEach(() => {
  try { rmSync(tmp, { recursive: true, force: true }); } catch {}
});

describe('extractRule', () => {
  it('returns the rule string from rule-extractor agent', async () => {
    mock.setOverride('rule-extractor', 'Use createServiceLogger, never console.log.');
    const rule = await extractRule({
      userMessage: "no don't use console.log, use createServiceLogger",
      previousAssistantMessage: 'I added console.log to debug.',
      projectRoot: tmp,
      sessionId: 'rx-test',
    });
    expect(rule).toBe('Use createServiceLogger, never console.log.');
  });

  it('returns null when extractor produces an empty response', async () => {
    mock.setOverride('rule-extractor', '');
    const rule = await extractRule({
      userMessage: 'just a quick one-off thing',
      projectRoot: tmp,
      sessionId: 'rx-empty',
    });
    expect(rule).toBeNull();
  });

  it('returns null when extractor outputs a question', async () => {
    mock.setOverride('rule-extractor', 'Did you mean to disable thinking?');
    const rule = await extractRule({
      userMessage: 'something something',
      projectRoot: tmp,
      sessionId: 'rx-q',
    });
    expect(rule).toBeNull();
  });
});

describe('detectAndLearn — auto-accept timer', () => {
  it('auto-accepts after the configured delay and writes the rule', async () => {
    mock.setOverride('rule-extractor', 'Always use atomicWrite for fs writes.');
    const events = [];
    await detectAndLearn({
      userMessage: "no don't write files directly, use atomicWrite",
      previousAssistantMessage: 'Wrote the file with fs.writeFileSync.',
      sessionId: 'aa-1',
      config: { learning: { auto_accept_seconds: 0 } },
      projectRoot: tmp,
      emit: (e) => events.push(e),
    });
    // Auto-accept ran on the next tick (0s). Wait one macrotask.
    await new Promise((r) => setTimeout(r, 50));
    const rules = parseExistingRules(tmp);
    expect(rules).toContain('Always use atomicWrite for fs writes.');
    expect(events.find((e) => e.type === 'rule_learned' && e.status === 'pending')).toBeTruthy();
    expect(events.find((e) => e.type === 'rule_learned' && e.status === 'accepted')).toBeTruthy();
  });

  it('dismiss cancels the auto-accept and the rule is not written', async () => {
    mock.setOverride('rule-extractor', 'Never import from src/legacy.');
    await detectAndLearn({
      userMessage: "no, never import from src/legacy",
      previousAssistantMessage: 'I added an import from src/legacy/utils.',
      sessionId: 'dis-1',
      config: { learning: { auto_accept_seconds: 5 } },
      projectRoot: tmp,
      emit: () => {},
    });
    const dismissed = dismissPendingRule('Never import from src/legacy.');
    expect(dismissed).toBe(true);
    expect(parseExistingRules(tmp)).not.toContain('Never import from src/legacy.');
  });

  it('skips when extractor returns no rule', async () => {
    mock.setOverride('rule-extractor', '');
    const result = await detectAndLearn({
      userMessage: "no don't do that",
      sessionId: 'no-rule-1',
      config: { learning: { auto_accept_seconds: 0 } },
      projectRoot: tmp,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('no-rule-extracted');
  });

  it('skips when learning is disabled', async () => {
    const result = await detectAndLearn({
      userMessage: "no don't use console.log",
      sessionId: 'off',
      config: { learning: { enabled: false } },
      projectRoot: tmp,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('disabled');
  });

  it('marks duplicates as such without writing', async () => {
    writeFileSync(path.join(tmp, '.forge', 'context.md'), '## Learned Rules\n- Use createServiceLogger, never console.log.\n');
    mock.setOverride('rule-extractor', 'Use createServiceLogger, never console.log.');
    const events = [];
    await detectAndLearn({
      userMessage: "no don't use console.log, use createServiceLogger",
      previousAssistantMessage: 'I added console.log.',
      sessionId: 'dup-1',
      config: { learning: { auto_accept_seconds: 0 } },
      projectRoot: tmp,
      emit: (e) => events.push(e),
    });
    expect(events.find((e) => e.status === 'duplicate')).toBeTruthy();
  });
});

describe('buildLearnedRulesContext (soft cap)', () => {
  it('returns empty content when no rules exist', () => {
    const r = buildLearnedRulesContext(tmp);
    expect(r.content).toBe('');
    expect(r.ruleCount).toBe(0);
    expect(r.overflow).toBe(false);
  });

  it('includes ALL rules even when over cap, with overflow=true', () => {
    const longRule = 'Always use a very specific named function for this very specific situation that comes up often enough.';
    const lines = ['# notes', '', '## Learned Rules'];
    for (let i = 0; i < 30; i++) lines.push(`- ${longRule} #${i}`);
    writeFileSync(path.join(tmp, '.forge', 'context.md'), lines.join('\n'));
    const r = buildLearnedRulesContext(tmp);
    expect(r.ruleCount).toBe(30);
    expect(r.overflow).toBe(true);
    expect(r.tokens).toBeGreaterThan(SOFT_CONTEXT_TOKEN_CAP);
    // Soft cap means NO truncation — all rules present.
    for (let i = 0; i < 30; i++) {
      expect(r.content).toContain(`#${i}`);
    }
  });

  it('does not flag overflow when under cap', () => {
    writeFileSync(path.join(tmp, '.forge', 'context.md'), '## Learned Rules\n- Short rule one.\n- Another short rule.\n');
    const r = buildLearnedRulesContext(tmp);
    expect(r.overflow).toBe(false);
    expect(r.ruleCount).toBe(2);
  });
});
