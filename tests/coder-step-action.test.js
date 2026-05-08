import { describe, it, expect } from 'vitest';
import './setup.js';
import { instantiateAgent } from '../lib/agents/registry.js';
import { buildStepActionRules } from '../lib/phases/execute.js';

describe('buildStepActionRules', () => {
  it('returns an explicit override for action: create', () => {
    const rules = buildStepActionRules({ action: 'create', files: ['app/new.js', 'app/page.js'] });
    expect(rules).toContain('CREATES new files');
    expect(rules).toContain('app/new.js');
    expect(rules).toContain('Do NOT call read_file or grep');
    expect(rules).toContain('write_file');
  });

  it('returns empty string for edit / delete / undefined', () => {
    expect(buildStepActionRules({ action: 'edit', files: ['x.js'] })).toBe('');
    expect(buildStepActionRules({ action: 'delete', files: ['x.js'] })).toBe('');
    expect(buildStepActionRules({ files: ['x.js'] })).toBe('');
    expect(buildStepActionRules(null)).toBe('');
  });
});

describe('coder system prompt with step action', () => {
  it('a create step injects the no-read override into the system prompt', () => {
    const coder = instantiateAgent('coder', {}, {});
    const prompt = coder.buildSystemPrompt({
      context: 'ctx',
      task: 'create the file',
      step_action_rules: buildStepActionRules({ action: 'create', files: ['app/new.js'] }),
    });
    expect(prompt).toContain('<step_action>');
    expect(prompt).toContain('Do NOT call read_file or grep');
    expect(prompt).toContain('app/new.js');
  });

  it('an edit step does NOT inject the override (read-before-edit rule still applies)', () => {
    const coder = instantiateAgent('coder', {}, {});
    const prompt = coder.buildSystemPrompt({
      context: 'ctx',
      task: 'edit the file',
      step_action_rules: buildStepActionRules({ action: 'edit', files: ['app/page.js'] }),
    });
    expect(prompt).not.toContain('<step_action>');
    expect(prompt).not.toContain('Do NOT call read_file or grep');
    // Generic rule is still present.
    expect(prompt).toContain('ALWAYS read a file before editing it');
  });
});
