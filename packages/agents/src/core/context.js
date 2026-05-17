import { CONTEXT } from '../constants/index.js';

// Default per-agent context budget (input side). Output reserve is the
// max_tokens the model will produce — these together must stay under
// profile.context_size. With profile defaults of 65536 ctx + 32768 max,
// agents get 32K of input budget, well above the prior 24K cap.
const DEFAULT_BUDGET = CONTEXT.DEFAULT_BUDGET;
const DEFAULT_TEMPLATE_RESERVE = CONTEXT.DEFAULT_TEMPLATE_RESERVE;
const DEFAULT_OUTPUT_RESERVE = CONTEXT.DEFAULT_OUTPUT_RESERVE;

export class ContextOverflowError extends Error {
  constructor(used, limit, hint) {
    super(`Agent prompt (${used} tokens) exceeds server context limit (${limit} tokens). ${hint}`);
    this.name = 'ContextOverflowError';
    this.used = used;
    this.limit = limit;
  }
}

export function assertWithinContext(messages, contextSize, outputReserve = DEFAULT_OUTPUT_RESERVE) {
  if (!contextSize) return;
  const used = countTokens(messages);
  if (used + outputReserve > contextSize) {
    throw new ContextOverflowError(
      used,
      contextSize,
      `Either reduce agents.context_budget in forge.config.yaml or restart llama-server with a larger -c value (currently configured ${contextSize}).`,
    );
  }
}

export function countTokens(text) {
  if (text == null) return 0;
  if (Array.isArray(text)) {
    return text.reduce((sum, item) => sum + countTokens(item), 0);
  }
  if (typeof text === 'object') {
    if (typeof text.content === 'string') return Math.ceil(text.content.length / 4);
    return Math.ceil(JSON.stringify(text).length / 4);
  }
  return Math.ceil(String(text).length / 4);
}

export function allocate({ template = '', context = '', prior = '', budget = DEFAULT_BUDGET, outputReserve = DEFAULT_OUTPUT_RESERVE } = {}) {
  const templateTokens = countTokens(template) || DEFAULT_TEMPLATE_RESERVE;
  const contextTokens = countTokens(context);
  const priorTokens = countTokens(prior);
  const remaining = budget - templateTokens - outputReserve;
  return {
    budget,
    templateTokens,
    contextTokens,
    priorTokens,
    used: templateTokens + contextTokens + priorTokens,
    remaining,
    overBudget: contextTokens + priorTokens > remaining,
  };
}

export function shouldGraduate(currentTokens, budget = DEFAULT_BUDGET, threshold = 0.7) {
  return currentTokens > budget * threshold;
}

export async function graduate(phaseName, fullArtifact, options = {}) {
  if (options.summarize) {
    return options.summarize(phaseName, fullArtifact);
  }
  return mechanicalSummary(phaseName, fullArtifact);
}

// Mechanical summary used when no smart summarizer is supplied. Generous
// head/tail since downstream agents need real context, not a teaser.
const SUMMARY_HEAD_CHARS = 8000;
const SUMMARY_TAIL_CHARS = 4000;
const SUMMARY_PASSTHROUGH_CHARS = 16000;

export function mechanicalSummary(phaseName, fullArtifact) {
  const text = typeof fullArtifact === 'string' ? fullArtifact : JSON.stringify(fullArtifact);
  if (text.length < SUMMARY_PASSTHROUGH_CHARS) {
    return { phase: phaseName, status: 'complete', summary: text, _truncated: false };
  }
  const head = text.slice(0, SUMMARY_HEAD_CHARS);
  const tail = text.slice(-SUMMARY_TAIL_CHARS);
  return {
    phase: phaseName,
    status: 'complete',
    summary: `${head}\n\n[...truncated ${text.length - SUMMARY_HEAD_CHARS - SUMMARY_TAIL_CHARS} chars...]\n\n${tail}`,
    _truncated: true,
  };
}

export const DEFAULTS = {
  budget: DEFAULT_BUDGET,
  templateReserve: DEFAULT_TEMPLATE_RESERVE,
  outputReserve: DEFAULT_OUTPUT_RESERVE,
};
