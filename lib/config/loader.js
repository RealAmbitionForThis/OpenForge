import { existsSync, readFileSync, writeFileSync, watch } from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { defaultConfig } from './defaults.js';
import { getProjectRoot } from '../project-root.js';
import { createLogger, FALLBACK_PROFILE } from '@openforge/agents';

const log = createLogger('config');

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj)) {
      deepFreeze(value);
    }
  }
  return obj;
}

function deepMerge(base, override) {
  if (override === null || override === undefined) return base;
  if (typeof base !== 'object' || typeof override !== 'object' || Array.isArray(base) || Array.isArray(override)) {
    return override;
  }
  const out = { ...base };
  for (const [k, v] of Object.entries(override)) {
    out[k] = (k in base) ? deepMerge(base[k], v) : v;
  }
  return out;
}

function configPath() {
  return path.join(getProjectRoot(), 'forge.config.yaml');
}

function readFromDisk() {
  const file = configPath();
  if (!existsSync(file)) return null;
  try {
    const raw = readFileSync(file, 'utf-8');
    return yaml.load(raw) || {};
  } catch (err) {
    log.error('config parse failed', { error: err.message });
    return null;
  }
}

// Migrate the pre-profile config layout (flat `llm:` block with model + sampling
// + qwen.* sub-block) into `models.profiles.default`. Idempotent — runs only
// when models is absent and llm has model-specific fields. Returns the migrated
// config and a boolean indicating whether anything changed.
export function migrateConfig(input) {
  if (!input || typeof input !== 'object') return { config: input, migrated: false };
  const hasModels = input.models && typeof input.models === 'object';
  const llm = input.llm || {};
  const looksLikeOldShape =
    !hasModels &&
    (llm.model || llm.context_size != null || llm.qwen || llm.use_soft_switch != null || llm.presence_penalty != null);
  if (!looksLikeOldShape) return { config: input, migrated: false };

  // Sampling defaults come from the agents-package FALLBACK_PROFILE — single
  // source of truth for the legacy migration path. Old configs that wrote
  // `llm.temperature` / `llm.presence_penalty` flat keys still get honored,
  // but everything else inherits FALLBACK_PROFILE so this file has no
  // hardcoded sampling numbers.
  const oldSampling = llm.qwen?.sampling;
  const fallbackNoThinking = FALLBACK_PROFILE.sampling?.no_thinking || {};
  const profile = {
    ...FALLBACK_PROFILE,
    display_name: llm.model || 'Local Model',
    gguf: llm.model || 'unknown',
    context_size: llm.context_size ?? FALLBACK_PROFILE.context_size,
    max_tokens: llm.max_tokens ?? FALLBACK_PROFILE.max_tokens,
    vram_estimate_gb: null,
    thinking: {
      ...FALLBACK_PROFILE.thinking,
      soft_switch: llm.use_soft_switch !== false,
    },
    sampling: oldSampling || {
      ...FALLBACK_PROFILE.sampling,
      no_thinking: {
        ...fallbackNoThinking,
        ...(llm.temperature != null ? { temperature: llm.temperature } : {}),
        ...(llm.presence_penalty != null ? { presence_penalty: llm.presence_penalty } : {}),
      },
    },
    server_command: null,
    timeout: llm.timeout ?? FALLBACK_PROFILE.timeout,
    retries: llm.retries ?? FALLBACK_PROFILE.retries,
  };

  const migrated = {
    ...input,
    llm: { endpoint: llm.endpoint || 'http://localhost:8080/v1', api_key: llm.api_key || '' },
    models: { active: 'default', profiles: { default: profile } },
  };
  log.info('migrated old llm config to models.profiles.default');
  return { config: migrated, migrated: true };
}

export function hasConfigFile() {
  return existsSync(configPath());
}

export function loadConfig() {
  if (globalThis.__openforgeConfig) return globalThis.__openforgeConfig;
  const fromDisk = readFromDisk();
  let merged = fromDisk ? deepMerge(defaultConfig, fromDisk) : { ...defaultConfig };
  // If the on-disk config used the pre-profile shape, migrate in-memory and
  // persist back to disk so subsequent loads use the new shape.
  const { config: maybeMigrated, migrated } = migrateConfig(merged);
  merged = maybeMigrated;
  if (migrated && existsSync(configPath())) {
    try {
      const yamlStr = yaml.dump(merged, { lineWidth: 120 });
      writeFileSync(configPath(), yamlStr, 'utf-8');
    } catch (err) {
      log.warn('migrated config write failed', { error: err.message });
    }
  }
  const warnings = validateConfig(merged);
  if (warnings.length > 0) {
    for (const w of warnings) log.warn('config warning: ' + w);
    globalThis.__openforgeConfigWarnings = warnings;
  }

  const frozen = deepFreeze(merged);
  globalThis.__openforgeConfig = frozen;

  const file = configPath();
  if (existsSync(file) && !globalThis.__openforgeConfigWatcher) {
    let debounce = null;
    try {
      const watcher = watch(file, () => {
        if (debounce) clearTimeout(debounce);
        debounce = setTimeout(() => {
          const next = readFromDisk();
          if (next) {
            const merged = deepMerge(defaultConfig, next);
            globalThis.__openforgeConfig = deepFreeze(merged);
            log.info('config reloaded');
          }
        }, 200);
      });
      globalThis.__openforgeConfigWatcher = watcher;
    } catch (err) {
      log.warn('config watcher unavailable', { error: err.message });
    }
  }

  return frozen;
}

export function getConfig() {
  return globalThis.__openforgeConfig || loadConfig();
}

export function writeConfig(updates) {
  const file = configPath();
  const next = deepMerge(getConfig(), updates);
  const yamlStr = yaml.dump(next, { lineWidth: 120 });
  writeFileSync(file, yamlStr, 'utf-8');
  globalThis.__openforgeConfig = deepFreeze(next);
  return next;
}

export function validateConfig(config) {
  const warnings = [];
  if (config.llm?.endpoint) {
    try { new URL(config.llm.endpoint); }
    catch { warnings.push(`llm.endpoint "${config.llm.endpoint}" is not a valid URL`); }
  }
  if (config.models?.active && config.models?.profiles) {
    if (!config.models.profiles[config.models.active]) {
      warnings.push(`models.active "${config.models.active}" not found in models.profiles`);
    }
  }
  const maxRounds = config.council?.max_rounds;
  if (maxRounds != null && (!Number.isInteger(maxRounds) || maxRounds < 1)) {
    warnings.push(`council.max_rounds must be a positive integer (got ${maxRounds})`);
  }
  return warnings;
}

export { configPath };
