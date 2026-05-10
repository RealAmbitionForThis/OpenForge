import { describe, it, expect } from 'vitest';
import './setup.js';
import { Agent, getSchema } from '../src/index.js';

const CORE_TEMPLATES = ['advocate', 'critic', 'consolidator', 'nitpicker', 'summarizer', 'devil-advocate'];

describe('Core templates', () => {
  for (const name of CORE_TEMPLATES) {
    it(`loads ${name}.yaml with required fields`, () => {
      const agent = new Agent(name);
      expect(agent.template.name).toBe(name);
      expect(typeof agent.template.prompt).toBe('string');
      expect(agent.template.prompt.length).toBeGreaterThan(40);
      // max_tokens used to be per-template; it is now resolved from the active
      // model profile in llm.js so the field is intentionally absent here.
      expect(agent.template.max_tokens).toBeUndefined();
    });

    it(`${name} schema name resolves to a Zod schema (or is "any"/"text")`, () => {
      const agent = new Agent(name);
      const schemaName = agent.template.schema || 'any';
      const s = getSchema(schemaName);
      expect(s).toBeTruthy();
    });

    it(`${name} prompt contains <task> and <output> sections`, () => {
      const agent = new Agent(name);
      expect(agent.template.prompt).toMatch(/<task>/);
      const assembled = agent.buildSystemPrompt();
      expect(assembled).toMatch(/<output>|<rules>/);
    });
  }
});
