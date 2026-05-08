import { compactMessages, shouldCompact } from './compact-messages.js';
import { stripThinkingFromHistory } from './llm.js';
import { assertWithinContext } from './context.js';
import { createLogger } from './log.js';
import { MonitoredOperation, getRegistry } from './monitor.js';

const log = createLogger('agentic-loop');

const MAX_ITERATIONS = 50;
const LOOP_DETECT_WINDOW = 3;
const TOOL_FREQUENCY_WINDOW = 7;
const TOOL_FREQUENCY_LIMIT = 5;

function callKey(name, args) {
  let argStr;
  try { argStr = typeof args === 'string' ? args : JSON.stringify(args); } catch { argStr = String(args); }
  return `${name}:${argStr}`;
}

export async function agenticLoop({
  client,
  agent,
  messages,
  tools,
  executeTool,
  config = {},
  sessionId = null,
  abortSignal,
  emit = () => {},
  maxIterations = MAX_ITERATIONS,
  contextBudget = 32000,
  summarizer = null,
} = {}) {
  if (!client) throw new Error('agenticLoop requires an llm client');
  if (!Array.isArray(messages)) throw new Error('agenticLoop requires messages array');
  if (typeof executeTool !== 'function') throw new Error('agenticLoop requires executeTool callback');

  let working = [...messages];
  const callHistory = [];
  const totalUsage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

  const agentName = agent?.template?.name || 'agent';
  const loopOp = new MonitoredOperation(`agent-loop: ${agentName}`, {
    timeout: config?.agents?.execution_timeout || 300000,
    stallThreshold: 60000,
    signal: abortSignal,
    metadata: { agent: agentName, sessionId },
    onProgress: (detail, elapsed) => {
      emit({ type: 'agent_progress', agent: agentName, sessionId, iteration: detail?.iteration, elapsed });
    },
    onStall: (ms) => {
      emit({ type: 'agent_stall', agent: agentName, sessionId, silent_for: ms,
        hint: 'Agent may be stuck in a reasoning loop' });
    },
    onTimeout: () => {
      emit({ type: 'agent_timeout', agent: agentName, sessionId });
    },
  });
  const registry = getRegistry();
  registry.register(loopOp);

  try {
    return await loopOp.run(async (loopMonitor) => {

  for (let iter = 0; iter < maxIterations; iter++) {
    if (abortSignal?.aborted) {
      const e = new Error('agenticLoop aborted');
      e.code = 'ABORTED';
      throw e;
    }

    loopMonitor.reportProgress({ iteration: iter });

    if (shouldCompact(working, contextBudget) && summarizer) {
      working = await compactMessages(working, contextBudget, summarizer);
    }

    const messagesForCall = stripThinkingFromHistory(working);

    if (config?.llm?.context_size) {
      assertWithinContext(messagesForCall, config.llm.context_size);
    }

    // Inner monitor: wraps each LLM call. Stall fires if no token in 30s
    // (model stuck), timeout matches the profile. Independent timeout from
    // the outer loop so a single stuck call doesn't kill the whole agent.
    const llmOp = new MonitoredOperation(`llm-call: ${agentName}`, {
      timeout: config?.llm?.timeout || 120000,
      stallThreshold: 30000,
      parent: loopMonitor,
      signal: abortSignal,
      metadata: { agent: agentName, sessionId, iteration: iter },
      onStall: (ms) => {
        emit({ type: 'llm_stall', agent: agentName, sessionId, silent_for: ms });
      },
      onTimeout: () => {
        emit({ type: 'llm_timeout', agent: agentName, sessionId });
      },
    });
    registry.register(llmOp);

    let response;
    try {
      response = await llmOp.run(async (llmMonitor) => client.chat(messagesForCall, {
        agent,
        tools,
        stream: true,
        sessionId,
        signal: llmMonitor.signal(),
        onToken: (tok, source) => {
          llmMonitor.reportProgress({ tokens: true });
          emit({ type: 'token', source, content: tok });
        },
      }));
    } finally {
      registry.complete(llmOp);
    }

    if (response.usage) {
      totalUsage.prompt_tokens += response.usage.prompt_tokens || 0;
      totalUsage.completion_tokens += response.usage.completion_tokens || 0;
      totalUsage.total_tokens += response.usage.total_tokens || 0;
    }

    const toolCalls = response.toolCalls || [];

    if (toolCalls.length === 0) {
      return {
        content: response.content || '',
        thinking: response.thinking || null,
        usage: totalUsage.total_tokens > 0 ? totalUsage : response.usage,
        iterations: iter + 1,
        messages: working,
      };
    }

    const assistantMsg = {
      role: 'assistant',
      content: response.content || null,
      tool_calls: toolCalls,
    };
    working.push(assistantMsg);

    for (const call of toolCalls) {
      const name = call.function?.name;
      const argStr = call.function?.arguments ?? '{}';
      const key = callKey(name, argStr);
      callHistory.push({ name, key, iter });

      if (detectExactLoop(callHistory)) {
        emit({ type: 'loop_detected', tool: name, args: argStr });
        log.warn('exact-loop break', { name, sessionId });
        return {
          content: response.content || '',
          thinking: response.thinking || null,
          usage: totalUsage.total_tokens > 0 ? totalUsage : response.usage,
          iterations: iter + 1,
          messages: working,
          loop: { kind: 'exact', tool: name },
        };
      }

      if (detectFrequencyLoop(callHistory)) {
        emit({ type: 'loop_warning', tool: name, count: TOOL_FREQUENCY_LIMIT });
      }

      emit({ type: 'tool_call_start', id: call.id, name, args: tryParse(argStr) });
      const startedAt = Date.now();
      const result = await executeTool({ name, args: argStr, sessionId });
      const durationMs = Date.now() - startedAt;

      const resultText = result.ok
        ? formatResult(result.result)
        : `Error from ${name}: ${result.error}\nConsider an alternate approach or ask the user.`;

      emit({ type: 'tool_call_result', id: call.id, ok: result.ok, result: result.ok ? result.result : { error: result.error }, duration: durationMs });

      working.push({
        role: 'tool',
        tool_call_id: call.id,
        content: resultText,
      });
    }
  }

  log.warn('max iterations reached', { sessionId, iterations: maxIterations });
  return {
    content: 'Max iterations reached without producing a final response.',
    thinking: null,
    usage: null,
    iterations: maxIterations,
    messages: working,
    maxedOut: true,
  };
    });
  } finally {
    registry.complete(loopOp);
  }
}

function tryParse(raw) {
  if (typeof raw !== 'string') return raw;
  try { return JSON.parse(raw); } catch { return raw; }
}

// Tool result fed back into the agent. Reviewers need to see whole files,
// whole grep hit lists, whole git logs — 8KB used to chop things mid-line.
// 32KB ≈ 8K tokens of result room, well under the per-call output budget.
function formatResult(result) {
  if (result == null) return 'null';
  if (typeof result === 'string') return result;
  return JSON.stringify(result, null, 2).slice(0, 32000);
}

function detectExactLoop(callHistory) {
  if (callHistory.length < LOOP_DETECT_WINDOW) return false;
  const last = callHistory.slice(-LOOP_DETECT_WINDOW);
  return last.every((c) => c.key === last[0].key);
}

function detectFrequencyLoop(callHistory) {
  if (callHistory.length < TOOL_FREQUENCY_WINDOW) return false;
  const window = callHistory.slice(-TOOL_FREQUENCY_WINDOW);
  const counts = {};
  for (const c of window) counts[c.name] = (counts[c.name] || 0) + 1;
  return Object.values(counts).some((v) => v >= TOOL_FREQUENCY_LIMIT);
}
