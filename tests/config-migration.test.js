import { describe, it, expect } from 'vitest';
import { migrateConfig } from '../lib/config/loader.js';

describe('migrateConfig() — old flat llm → models.profiles', () => {
  it('does nothing when models is already present', () => {
    const input = {
      llm: { endpoint: 'http://x' },
      models: { active: 'foo', profiles: { foo: { gguf: 'foo' } } },
    };
    const { config, migrated } = migrateConfig(input);
    expect(migrated).toBe(false);
    expect(config).toBe(input);
  });

  it('does nothing when llm has no model-specific fields', () => {
    const input = { llm: { endpoint: 'http://localhost:8080/v1' } };
    const { config, migrated } = migrateConfig(input);
    expect(migrated).toBe(false);
    expect(config).toBe(input);
  });

  it('migrates flat llm with model field into models.profiles.default', () => {
    const input = {
      llm: {
        endpoint: 'http://localhost:8080/v1',
        model: 'qwen3.6-old',
        api_key: 'k',
        temperature: 0.7,
        max_tokens: 8192,
        context_size: 32768,
        presence_penalty: 1.5,
        timeout: 60000,
        retries: 5,
        use_soft_switch: true,
      },
    };
    const { config, migrated } = migrateConfig(input);
    expect(migrated).toBe(true);
    expect(config.models.active).toBe('default');
    const profile = config.models.profiles.default;
    expect(profile.gguf).toBe('qwen3.6-old');
    expect(profile.context_size).toBe(32768);
    expect(profile.max_tokens).toBe(8192);
    expect(profile.thinking.format).toBe('gemma');
    expect(profile.thinking.soft_switch).toBe(true);
    expect(profile.sampling.no_thinking.temperature).toBe(0.7);
    expect(profile.sampling.no_thinking.presence_penalty).toBe(1.5);
    expect(profile.tools.presence_penalty_override).toBe(0.0);
    expect(profile.timeout).toBe(60000);
    expect(profile.retries).toBe(5);
    // llm block keeps endpoint + api_key only
    expect(config.llm.endpoint).toBe('http://localhost:8080/v1');
    expect(config.llm.api_key).toBe('k');
    expect(config.llm.model).toBeUndefined();
  });

  it('preserves qwen.sampling when present in old config', () => {
    const customSampling = {
      thinking: { temperature: 0.55, top_p: 0.9, top_k: 30 },
      no_thinking: { temperature: 0.8, top_p: 0.7 },
    };
    const input = {
      llm: { endpoint: 'http://x', model: 'm', context_size: 16384, qwen: { sampling: customSampling } },
    };
    const { config, migrated } = migrateConfig(input);
    expect(migrated).toBe(true);
    expect(config.models.profiles.default.sampling).toEqual(customSampling);
  });

  it('migrating again is idempotent (already-migrated is detected by models presence)', () => {
    const input = {
      llm: { endpoint: 'http://x', model: 'm', context_size: 16384 },
    };
    const first = migrateConfig(input);
    expect(first.migrated).toBe(true);
    const second = migrateConfig(first.config);
    expect(second.migrated).toBe(false);
    expect(second.config).toBe(first.config);
  });
});
