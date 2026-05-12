import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Agent } from '@openforge/agents';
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
    } catch {}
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
