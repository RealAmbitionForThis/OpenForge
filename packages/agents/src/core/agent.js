import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { getClient } from './llm.js';
import { runWithRetry } from './validator.js';
import { injectPlaceholders } from './prompt.js';
import { getSharedSuffix } from './shared-prompt.js';
import { createLogger } from './log.js';

const log = createLogger('agent');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILTIN_TEMPLATE_DIR = path.resolve(HERE, '..', 'templates');

function tryReadYaml(filePath) {
  if (!existsSync(filePath)) return null;
  const raw = readFileSync(filePath, 'utf-8');
  return yaml.load(raw);
}

export function loadTemplate({ name, projectRoot, customDir, builtinDir = BUILTIN_TEMPLATE_DIR, extraDirs = [] }) {
  if (projectRoot) {
    const projectPath = path.join(projectRoot, '.forge', 'agents', `${name}.yaml`);
    const projectTemplate = tryReadYaml(projectPath);
    if (projectTemplate) return { template: projectTemplate, source: projectPath };
  }
  if (customDir) {
    const customPath = path.join(customDir, `${name}.yaml`);
    const customTemplate = tryReadYaml(customPath);
    if (customTemplate) return { template: customTemplate, source: customPath };
  }
  for (const dir of extraDirs) {
    const candidate = path.join(dir, `${name}.yaml`);
    const tpl = tryReadYaml(candidate);
    if (tpl) return { template: tpl, source: candidate };
  }
  const builtinPath = path.join(builtinDir, `${name}.yaml`);
  const builtin = tryReadYaml(builtinPath);
  if (builtin) return { template: builtin, source: builtinPath };
  throw new Error(`Template not found: ${name} (looked in project, custom, extras, builtin)`);
}

export class Agent {
  constructor(name, config = {}, options = {}) {
    this.name = name;
    this.config = config;
    this.options = options;

    if (options.template) {
      this.template = options.template;
      this.templateSource = '<inline>';
    } else {
      const loaded = loadTemplate({
        name,
        projectRoot: options.projectRoot,
        customDir: options.customDir,
        builtinDir: options.builtinDir,
        extraDirs: options.extraDirs || [],
      });
      this.template = loaded.template;
      this.templateSource = loaded.source;
    }

    if (!this.template.name) this.template.name = name;
  }

  buildSystemPrompt(values = {}) {
    const allValues = {
      project_info: '',
      coding_mode_rules: '',
      context: '',
      task: '',
      platform: process.platform,
      ...values,
    };
    const base = injectPlaceholders(this.template.prompt || '', allValues);
    const suffix = getSharedSuffix(this.template.schema);
    return suffix ? base + suffix : base;
  }

  buildMessages({ context = '', task = '', priorMessages = null, extraNote = null }) {
    if (priorMessages) {
      return priorMessages;
    }
    const system = this.buildSystemPrompt({ context, task });
    const userParts = [];
    if (task) userParts.push(task);
    if (extraNote) userParts.push(`\n\n[validation feedback]\n${extraNote}`);
    return [
      { role: 'system', content: system },
      { role: 'user', content: userParts.join('\n') || ' ' },
    ];
  }

  async run({ context = '', task = '', sessionId = null, priorMessages = null, tools = null, stream = false, onToken = null, signal = null } = {}) {
    const client = getClient(this.config);
    const schemaName = this.template.schema || null;
    const result = await runWithRetry({
      schemaName,
      callFn: async (extraNote) => {
        const messages = this.buildMessages({ context, task, priorMessages, extraNote });
        return client.chat(messages, {
          agent: this,
          tools,
          stream,
          onToken,
          sessionId,
          signal,
        });
      },
      maxRetries: this.options.maxRetries ?? 3,
    });

    log.debug('agent run complete', { agent: this.name, sessionId, attempts: result.attempts });
    return {
      agent: this.name,
      template: this.templateSource,
      response: result.response,
      parsed: result.parsed,
      attempts: result.attempts,
      usage: result.response?.usage || null,
    };
  }
}
