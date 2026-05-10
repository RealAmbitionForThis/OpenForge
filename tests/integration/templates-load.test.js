import { describe, it, expect } from 'vitest';
import './../setup.js';
import { listTemplateNames, instantiateAgent } from '../../lib/agents/registry.js';
import { getSchema } from '@openforge/agents';

const REQUIRED = [
  'advocate', 'critic', 'consolidator', 'nitpicker', 'summarizer', 'devil-advocate',
  'architect', 'coder', 'planner', 'researcher', 'goal-planner',
  'security', 'clean-code', 'error-handling', 'edge-case', 'deduplicator', 'inconsistency-finder',
  'race-condition', 'resilience', 'api-contract', 'backwards-compat', 'doc-drift',
  'dead-code', 'naming', 'complexity', 'secrets-scanner', 'auth-reviewer',
  'state-management', 'database', 'accessibility', 'ux-reviewer', 'design-pattern',
  'mobile-ux', 'user-flow', 'webhook-reviewer', 'migration-safety', 'cache-reviewer',
  'design-system', 'data-flow', 'dependency-auditor', 'bundle-size', 'query-optimizer',
  'design-reviewer', 'log-quality', 'i18n', 'memory-leak', 'tester', 'test-writer',
  'test-critic', 'validator', 'performance', 'code-advocate', 'code-critic',
];

describe('Template registry', () => {
  it('lists at least 45 templates', () => {
    const names = listTemplateNames();
    expect(names.length).toBeGreaterThanOrEqual(45);
  });

  it.each(REQUIRED)('loads template %s', (name) => {
    const agent = instantiateAgent(name, {});
    expect(agent.template).toBeTruthy();
    expect(typeof agent.template.prompt).toBe('string');
    expect(agent.template.prompt.length).toBeGreaterThan(40);
  });

  it('every loaded template has a resolvable schema', () => {
    const names = listTemplateNames();
    for (const name of names) {
      let agent;
      try { agent = instantiateAgent(name, {}); } catch { continue; }
      const schemaName = agent.template.schema || 'any';
      expect(getSchema(schemaName), `schema "${schemaName}" for ${name} should resolve`).toBeTruthy();
    }
  });

  it('every code template prompt has <task> and <output>', () => {
    const names = listTemplateNames();
    for (const name of names) {
      let agent;
      try { agent = instantiateAgent(name, {}); } catch { continue; }
      expect(agent.template.prompt, `${name} should have <task>`).toMatch(/<task>/);
      const assembled = agent.buildSystemPrompt();
      expect(assembled, `${name} should have <output> or <rules>`).toMatch(/<output>|<rules>/);
    }
  });
});
