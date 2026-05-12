// Task classifier — LLM-based.
//
// The classifier agent reads the user's message + plan and chooses 1-3
// categories from the registry below. Each category maps to a fixed list of
// specialist agents (so the LLM picks intent, not template names — preventing
// hallucinated agents from being seated).
//
// Returns: { categories: [{name, confidence, reason}], specialists: string[],
//            reason: string, fallback: bool }
//
// fallback=true means the LLM call failed or returned nothing usable; the
// caller should seat its static default council instead.

import { instantiateAgent } from '../agents/registry.js';
import { createLogger, schemas } from '@openforge/agents';

const log = createLogger('classify');
const VALID_MODES = new Set(schemas.VALID_CODING_MODES);

// Registry of valid task categories. The LLM picks names from this set and
// the code maps them to specialist agents. The LLM never names agents
// directly — that prevents hallucinated template names from leaking through.
export const TASK_CATEGORIES = {
  design: {
    description: 'UI / UX work — layout, components, styling, responsiveness, animation, accessibility.',
    agents: ['design-reviewer', 'ux-reviewer', 'user-flow', 'accessibility', 'mobile-ux', 'design-system', 'responsive-design'],
  },
  security: {
    description: 'Authentication, authorization, secrets, injection, OWASP-class vulnerabilities.',
    agents: ['security', 'auth-reviewer', 'secrets-scanner', 'race-condition'],
  },
  performance: {
    description: 'Speed, memory, bundle size, caching, query optimization, render performance.',
    agents: ['performance', 'query-optimizer', 'bundle-size', 'cache-reviewer', 'memory-leak'],
  },
  database: {
    description: 'Schema, migrations, models, transactions, indexes, foreign keys, data integrity.',
    agents: ['database', 'migration-safety', 'query-optimizer', 'backwards-compat', 'data-integrity'],
  },
  api: {
    description: 'Endpoints, routes, REST/GraphQL contracts, webhooks, request/response shape.',
    agents: ['api-contract', 'backwards-compat', 'webhook-reviewer', 'error-handling'],
  },
  testing: {
    description: 'Test coverage, fixtures, mocks, assertions, regression / e2e / integration / unit tests.',
    agents: ['tester', 'test-writer', 'test-critic', 'edge-case'],
  },
  refactor: {
    description: 'Code structure — DRY, extract, simplify, rename, reorganize, design patterns.',
    agents: ['clean-code', 'deduplicator', 'inconsistency-finder', 'naming', 'complexity', 'design-pattern'],
  },
  state: {
    description: 'State management — stores, context, real-time, sockets, derived state, subscriptions.',
    agents: ['state-management', 'race-condition', 'data-flow', 'concurrency'],
  },
  errors: {
    description: 'Bug fixes, crashes, exceptions, error handling, edge cases, resilience.',
    agents: ['error-handling', 'edge-case', 'race-condition', 'resilience', 'error-messages'],
  },
};

export const VALID_CATEGORIES = new Set(Object.keys(TASK_CATEGORIES));

function buildClassifierContext(message, plan, sessionState) {
  const planSummary = plan && typeof plan === 'object'
    ? JSON.stringify({
        steps: (plan.steps || []).slice(0, 12).map((s) => ({
          id: s.id,
          description: s.description,
          files: s.files,
        })),
        summary: plan.summary,
      }, null, 2)
    : null;

  const catalog = Object.entries(TASK_CATEGORIES)
    .map(([name, def]) => `- **${name}** — ${def.description}`)
    .join('\n');

  const parts = [
    '<categories>',
    catalog,
    '</categories>',
    '',
    '<user_message>',
    String(message || ''),
    '</user_message>',
  ];
  if (planSummary) {
    parts.push('', '<plan>', planSummary, '</plan>');
  }
  if (sessionState?.fileMap && plan?.steps) {
    const affectedFiles = [...new Set((plan.steps || []).flatMap(s => s.files || []))];
    const fileStructures = affectedFiles
      .filter(f => sessionState.fileMap[f])
      .map(f => {
        const entry = sessionState.fileMap[f];
        return `${f}: exports=[${(entry.exports || []).map(e => e.name).join(', ')}], imports=[${(entry.imports || []).map(i => i.from).join(', ')}]`;
      })
      .join('\n');
    if (fileStructures) {
      parts.push('', '<affected_file_structure>', fileStructures, '</affected_file_structure>');
    }
  }
  return parts.join('\n');
}

// Run the LLM-based classifier. Returns the same shape regardless of whether
// the LLM call succeeded — fallback=true signals the caller to use defaults.
export async function classify(message, plan = null, options = {}) {
  const { config, projectRoot, sessionId, sessionState } = options;

  let agent;
  try {
    agent = instantiateAgent('task-classifier', config?.llm || {}, { projectRoot });
  } catch (err) {
    log.warn('task-classifier template missing — falling back to default council', { err: err.message });
    return { categories: [], specialists: [], fallback: true, reason: 'Classifier template not loaded.' };
  }

  let result;
  try {
    result = await agent.run({
      context: buildClassifierContext(message, plan, sessionState),
      task: 'Classify this task. Pick 1-3 categories from the catalog. Reply with ONLY valid JSON in the schema below.',
      sessionId,
    });
  } catch (err) {
    log.warn('classifier LLM call failed — falling back', { err: err.message });
    return { categories: [], specialists: [], fallback: true, reason: `Classifier LLM call failed: ${err.message}` };
  }

  const parsed = result?.parsed;
  if (!parsed || !Array.isArray(parsed.categories) || parsed.categories.length === 0) {
    return { categories: [], specialists: [], fallback: true, reason: 'Classifier returned no categories.' };
  }

  // Filter to known categories — drop hallucinated names.
  const valid = parsed.categories
    .filter((c) => c && typeof c.name === 'string' && VALID_CATEGORIES.has(c.name))
    .map((c) => ({
      name: c.name,
      confidence: typeof c.confidence === 'number' ? c.confidence : 0.5,
      reason: typeof c.reason === 'string' ? c.reason : '',
    }))
    .slice(0, options.maxCategories ?? 3);

  if (valid.length === 0) {
    return { categories: [], specialists: [], fallback: true, reason: 'Classifier returned only unknown categories.' };
  }

  const seen = new Set();
  const specialists = [];
  for (const c of valid) {
    const allAgents = TASK_CATEGORIES[c.name].agents;
    const limit = c.confidence >= 0.7 ? allAgents.length
      : c.confidence >= 0.4 ? 3
      : 1;
    for (const agentName of allAgents.slice(0, limit)) {
      if (!seen.has(agentName)) {
        seen.add(agentName);
        specialists.push(agentName);
      }
    }
  }

  return {
    categories: valid,
    specialists,
    fallback: false,
    reason: `Classified as ${valid.map((c) => c.name).join(', ')} — seating ${specialists.length} specialist(s).`,
  };
}

// Compose the full council roster from a classification result + config.
// - Always-present core: advocate, attacker (mapped to critic via registry), nitpicker
// - Always-present for code: error-handling, edge-case (config.always_include)
// - Dynamic specialists: classification.specialists (subject to min/max + override include/exclude)
// - Fallback when classification empty: config.default_agents
export function composeCouncil(classification, config = {}) {
  const cc = config?.council || {};
  const dynamic = cc.dynamic !== false;
  const alwaysInclude = Array.isArray(cc.always_include) ? cc.always_include : ['error-handling', 'edge-case'];
  const overrideInclude = Array.isArray(cc.override_include) ? cc.override_include : [];
  const overrideExclude = new Set((Array.isArray(cc.override_exclude) ? cc.override_exclude : []).map(String));
  const minSpecialists = cc.min_specialists ?? 2;
  const maxSpecialists = cc.max_specialists ?? 8;
  const defaults = Array.isArray(cc.default_agents) ? cc.default_agents : ['advocate', 'critic', 'edge-case'];

  if (!dynamic) {
    const list = dedupe([...defaults, ...overrideInclude]).filter((a) => !overrideExclude.has(a));
    return { agents: list, reason: 'Dynamic composition disabled — using forge.config.yaml default_agents.', categories: [] };
  }

  const core = ['advocate', 'attacker', 'nitpicker'];

  if (!classification || classification.fallback) {
    const list = dedupe([...defaults, ...overrideInclude]).filter((a) => !overrideExclude.has(a));
    return {
      agents: list,
      reason: classification?.reason || 'No classification — using default council.',
      categories: [],
    };
  }

  const specialists = classification.specialists.slice(0, maxSpecialists);
  if (specialists.length < minSpecialists) {
    for (const fallback of defaults) {
      if (specialists.length >= minSpecialists) break;
      if (!specialists.includes(fallback)) specialists.push(fallback);
    }
  }

  const all = dedupe([...core, ...alwaysInclude, ...specialists, ...overrideInclude]).filter((a) => !overrideExclude.has(a));
  return {
    agents: all,
    reason: classification.reason,
    categories: classification.categories,
  };
}

function dedupe(arr) {
  const seen = new Set();
  const out = [];
  for (const v of arr) {
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

function buildModeSelectorContext(message, plan, files) {
  const planSummary = plan && typeof plan === 'object'
    ? JSON.stringify({
        steps: (plan.steps || []).slice(0, 12).map((s) => ({
          id: s.id,
          description: s.description,
          files: s.files,
        })),
      }, null, 2)
    : null;

  const parts = [
    '<user_message>',
    String(message || ''),
    '</user_message>',
  ];
  if (planSummary) parts.push('', '<plan>', planSummary, '</plan>');
  if (Array.isArray(files) && files.length > 0) {
    parts.push('', '<affected_files>', files.slice(0, 30).join('\n'), '</affected_files>');
  }
  return parts.join('\n');
}

// Pick the most cautious coding mode for the task. Falls back to the config
// default on LLM failure or invalid output. Caller decides whether to apply it
// (user override beats this).
export async function selectCodingMode(message, plan = null, options = {}) {
  const { config, projectRoot, sessionId, files = [] } = options;
  const fallbackMode = config?.coding?.mode || 'careful';

  let agent;
  try {
    agent = instantiateAgent('mode-selector', config?.llm || {}, { projectRoot });
  } catch (err) {
    log.warn('mode-selector template missing — using config default', { fallbackMode, err: err.message });
    return { mode: fallbackMode, reason: 'mode-selector template missing — using config default', fallback: true };
  }

  let result;
  try {
    result = await agent.run({
      context: buildModeSelectorContext(message, plan, files),
      task: 'Select the safest coding mode for this task. Reply with ONLY valid JSON in the schema below.',
      sessionId,
    });
  } catch (err) {
    log.warn('mode-selector LLM call failed — using config default', { fallbackMode, err: err.message });
    return { mode: fallbackMode, reason: `mode-selector LLM call failed — using config default`, fallback: true };
  }

  const parsed = result?.parsed;
  if (!parsed || typeof parsed.mode !== 'string' || !VALID_MODES.has(parsed.mode)) {
    return { mode: fallbackMode, reason: 'mode-selector returned invalid mode — using config default', fallback: true };
  }

  return {
    mode: parsed.mode,
    reason: typeof parsed.reason === 'string' && parsed.reason.length > 0 ? parsed.reason : `Selected ${parsed.mode}`,
    fallback: false,
  };
}
