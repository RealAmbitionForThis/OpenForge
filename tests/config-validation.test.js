import { describe, it, expect } from 'vitest';
import { validateConfig } from '../lib/config/loader.js';

describe('validateConfig', () => {
  it('returns no warnings for valid config', () => {
    const config = {
      llm: { endpoint: 'http://localhost:8080/v1' },
      models: { active: 'default', profiles: { default: {} } },
      council: { max_rounds: 5 },
    };
    expect(validateConfig(config)).toEqual([]);
  });

  it('warns on invalid endpoint URL', () => {
    const config = { llm: { endpoint: 'not-a-url' } };
    const warnings = validateConfig(config);
    expect(warnings.length).toBe(1);
    expect(warnings[0]).toMatch(/not a valid URL/);
  });

  it('warns when active profile not found in profiles', () => {
    const config = {
      models: { active: 'missing', profiles: { default: {} } },
    };
    const warnings = validateConfig(config);
    expect(warnings.length).toBe(1);
    expect(warnings[0]).toMatch(/not found in models\.profiles/);
  });

  it('warns on invalid max_rounds', () => {
    const config = { council: { max_rounds: -1 } };
    const warnings = validateConfig(config);
    expect(warnings.length).toBe(1);
    expect(warnings[0]).toMatch(/positive integer/);
  });

  it('warns on non-integer max_rounds', () => {
    const config = { council: { max_rounds: 2.5 } };
    const warnings = validateConfig(config);
    expect(warnings.length).toBe(1);
    expect(warnings[0]).toMatch(/positive integer/);
  });

  it('returns no warnings when optional fields are missing', () => {
    expect(validateConfig({})).toEqual([]);
    expect(validateConfig({ llm: {} })).toEqual([]);
    expect(validateConfig({ council: {} })).toEqual([]);
  });
});
