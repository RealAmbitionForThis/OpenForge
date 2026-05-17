import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Agent } from '@openforge/agents';
import yaml from 'js-yaml';
import { getProjectRoot } from '../project-root.js';
import { loadConfig } from '../config/loader.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CODE_TEMPLATE_DIR = path.resolve(HERE, 'templates');

function projectTemplateDir(projectRoot) {
  return path.join(projectRoot, '.forge', 'agents');
}

export function listTemplateNames() {
  const names = new Set();
  const root = getProjectRoot();
  for (const dir of [projectTemplateDir(root), CODE_TEMPLATE_DIR]) {
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)) {
      if (file.endsWith('.yaml') && !file.startsWith('_')) names.add(file.replace(/\.yaml$/, ''));
    }
  }
  return [...names].sort();
}

// Some council roles share a template but appear under different labels
// (D6 in the plan: "attacker" is the adversarial-mode label for the critic
// agent). Alias the template name on load while keeping the public role name
// so the UI still shows "attacker".
const TEMPLATE_ALIASES = {
  attacker: 'critic',
};

export function instantiateAgent(name, config = {}, options = {}) {
  // Callers historically pass config.llm (no models section). Merge in
  // models.profiles so the LLM client can resolve the active profile.
  let effectiveConfig = config;
  if (!config.models) {
    try {
      const full = loadConfig();
      if (full?.models) effectiveConfig = { ...config, models: full.models };
    } catch {
      // loadConfig failure here is non-fatal — caller's `config` is still used.
    }
  }
  const projectRoot = options.projectRoot || getProjectRoot();
  const templateName = TEMPLATE_ALIASES[name] || name;
  const agent = new Agent(templateName, effectiveConfig, {
    ...options,
    projectRoot,
    extraDirs: [...(options.extraDirs || []), CODE_TEMPLATE_DIR],
  });
  // Keep the role label the council passed in (so UI/events show "attacker"
  // even though the underlying template is critic.yaml).
  agent.name = name;
  if (agent.template) agent.template.name = name;
  return agent;
}

export const CODE_TEMPLATE_PATH = CODE_TEMPLATE_DIR;

const SCHEMA_CACHE = new Map();

function findTemplateFile(name) {
  const fileName = `${name}.yaml`;
  const candidates = [
    path.join(projectTemplateDir(getProjectRoot()), fileName),
    path.join(CODE_TEMPLATE_DIR, fileName),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

// Read the `schema:` field from an agent template (e.g. "findings",
// "system-map", "any", null, or undefined for free-form). Used by the SSE
// emitter to tell the client up-front whether an agent's output will be JSON
// so the chat UI can show a structured placeholder instead of raw braces.
export function getAgentSchema(name) {
  if (!name) return undefined;
  const templateName = TEMPLATE_ALIASES[name] || name;
  if (SCHEMA_CACHE.has(templateName)) return SCHEMA_CACHE.get(templateName);
  const file = findTemplateFile(templateName);
  if (!file) {
    SCHEMA_CACHE.set(templateName, undefined);
    return undefined;
  }
  try {
    const parsed = yaml.load(readFileSync(file, 'utf8'));
    const schema = parsed && typeof parsed === 'object' ? parsed.schema : undefined;
    SCHEMA_CACHE.set(templateName, schema);
    return schema;
  } catch {
    SCHEMA_CACHE.set(templateName, undefined);
    return undefined;
  }
}
