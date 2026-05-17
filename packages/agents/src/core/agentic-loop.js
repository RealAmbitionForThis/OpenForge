import { compactMessages, shouldCompact, trimOldToolResults } from './compact-messages.js';
import { stripThinkingFromHistory, summarizeThinking } from './llm.js';
import { assertWithinContext, countTokens } from './context.js';
import { createLogger } from './log.js';
import { MonitoredOperation, getRegistry } from './monitor.js';
import { drain as drainSteerMessages } from './steer-queue.js';
import { defaultConfig } from '../../../../lib/config/defaults.js';
import { AGENTIC_LOOP } from '../constants/index.js';

const log = createLogger('agentic-loop');

const MAX_ITERATIONS = AGENTIC_LOOP.MAX_ITERATIONS;
const LOOP_DETECT_WINDOW = AGENTIC_LOOP.LOOP_DETECT_WINDOW;
const TOOL_FREQUENCY_WINDOW = AGENTIC_LOOP.TOOL_FREQUENCY_WINDOW;
const TOOL_FREQUENCY_LIMIT = AGENTIC_LOOP.TOOL_FREQUENCY_LIMIT;
const SIMILAR_CALL_THRESHOLD = AGENTIC_LOOP.SIMILAR_CALL_THRESHOLD;
const READ_ONLY_TOOLS = new Set(AGENTIC_LOOP.READ_ONLY_TOOLS);

function callKey(name, args) {
  let argStr;
  try { argStr = typeof args === 'string' ? args : JSON.stringify(args); } catch { argStr = String(args); }
  return `${name}:${argStr}`;
}

function callSignature(name, args) {
  let parsed;
  try { parsed = typeof args === 'string' ? JSON.parse(args) : args; } catch { return name; }
  const primary = parsed?.path || parsed?.file || parsed?.pattern || parsed?.command;
  if (typeof primary === 'string') return `${name}:${primary}`;
  const firstStr = Object.values(parsed || {}).find((v) => typeof v === 'string');
  return firstStr ? `${name}:${firstStr}` : name;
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
  summarizer = null,
} = {}) {
  if (!client) throw new Error('agenticLoop requires an llm client');
  if (!Array.isArray(messages)) throw new Error('agenticLoop requires messages array');
  if (typeof executeTool !== 'function') throw new Error('agenticLoop requires executeTool callback');

  let working = [...messages];
  const callHistory = [];
  const totalUsage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  const accumulatedThinking = [];
  let consecutiveFailures = 0;
  const CONSECUTIVE_FAILURE_LIMIT = AGENTIC_LOOP.CONSECUTIVE_FAILURE_LIMIT;
  let consecutiveSimilar = { signature: null, count: 0 };
  // Messages before this index are from prior turns — strip thinking from
  // those. Messages at or after this index are part of the current tool-call
  // chain and must keep their thoughts intact.
  const turnStartIdx = working.length;

  const agentName = agent?.template?.name || 'agent';
  const loopOp = new MonitoredOperation(`agent-loop: ${agentName}`, {
    timeout: config?.agents?.execution_timeout || defaultConfig.agents.execution_timeout,
    stallThreshold: config?.agents?.stall_threshold ?? defaultConfig.agents.stall_threshold,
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

    if (sessionId) {
      const steered = drainSteerMessages(sessionId);
      for (const msg of steered) {
        working.push({ role: 'user', content: `[user guidance] ${msg}` });
        emit({ type: 'steer', content: msg, agent: agentName, sessionId });
        log.info('injected steer message', { sessionId, agent: agentName, iteration: iter });
      }
    }

    const contextSize = client.profile.context_size;
    const maxTokens = client.profile.max_tokens;
    const inputBudget = (config?.llm?.context_size || 65536) - (config?.llm?.max_tokens || 8192);

    let compacted = false;
    if (shouldCompact(working, inputBudget) && summarizer) {
      working = await compactMessages(working, contextSize, maxTokens, summarizer);
      compacted = true;
    }

    // After compaction, turnStartIdx is stale — the array was reorganized.
    // Skip the split and strip thinking from everything.
    const messagesForCall = compacted
      ? [...stripThinkingFromHistory(working)]
      : (turnStartIdx > 0
          ? [...stripThinkingFromHistory(working.slice(0, turnStartIdx)), ...working.slice(turnStartIdx)]
          : [...working]);

    const trimmedMessages = trimOldToolResults(messagesForCall, inputBudget);
    const trimmedCount = messagesForCall.filter((m, i) => m.role === 'tool' && trimmedMessages[i]?.content !== m.content).length;

    if (contextSize) {
      assertWithinContext(trimmedMessages, contextSize);
    }

    {
      const sysMsg = trimmedMessages.find((m) => m.role === 'system');
      const userMsgs = trimmedMessages.filter((m) => m.role === 'user');
      const assistantMsgs = trimmedMessages.filter((m) => m.role === 'assistant');
      const toolMsgs = trimmedMessages.filter((m) => m.role === 'tool');
      const toolSchemaTokens = tools ? countTokens(JSON.stringify(tools)) : 0;
      const totalTokensEstimate = countTokens(trimmedMessages) + toolSchemaTokens;
      const utilizationPercent = (totalTokensEstimate / inputBudget) * 100;

      emit({
        type: 'prompt_context',
        agent: agentName,
        iteration: iter,
        breakdown: {
          systemPromptTokens: countTokens(sysMsg),
          userTokens: countTokens(userMsgs),
          assistantTokens: countTokens(assistantMsgs),
          toolResultTokens: countTokens(toolMsgs),
          toolSchemaTokens,
          totalMessages: trimmedMessages.length,
          totalTokensEstimate,
        },
        systemPromptPreview: sysMsg?.content || '',
        trimmedCount,
        compacted,
        contextBudget: contextSize,
        inputBudget,
        utilizationPercent,
      });
    }

    const llmOp = new MonitoredOperation(`llm-call: ${agentName}`, {
      timeout: config?.llm?.timeout || defaultConfig.llm.timeout,
      stallThreshold: config?.agents?.llm_stall_threshold ?? defaultConfig.agents.llm_stall_threshold,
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
      response = await llmOp.run(async (llmMonitor) => client.chat(trimmedMessages, {
        agent,
        tools,
        stream: true,
        sessionId,
        signal: llmMonitor.signal(),
        onToken: (tok, source) => {
          llmMonitor.reportProgress({ tokens: true });
          emit({ type: 'token', source, content: tok });
        },
        onToolCallStart: ({ id, name }) => {
          emit({ type: 'tool_call_start', id, name, args: null });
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

    if (response.thinking) accumulatedThinking.push(response.thinking);

    const toolCalls = response.toolCalls || [];

    if (response.loopTruncated) {
      emit({ type: 'loop_detected', source: 'stream', agent: agentName });
      log.warn('stream loop truncation — ending turn', { sessionId, agent: agentName });
      const completedIds = new Set((response.toolCalls || []).map((tc) => tc.id));
      for (const announcedId of response.announcedToolCallIds || []) {
        if (!completedIds.has(announcedId)) {
          emit({ type: 'tool_call_result', id: announcedId, ok: false, result: { error: 'truncated' }, duration: 0 });
        }
      }
      return {
        content: response.content || '',
        thinking: response.thinking || null,
        thinkingSummary: accumulatedThinking.length > 0
          ? summarizeThinking(accumulatedThinking.join('\n---\n'))
          : null,
        usage: totalUsage.total_tokens > 0 ? totalUsage : response.usage,
        iterations: iter + 1,
        messages: working,
        loop: { kind: 'stream-truncated' },
      };
    }

    if (toolCalls.length === 0) {
      return {
        content: response.content || '',
        thinking: response.thinking || null,
        thinkingSummary: accumulatedThinking.length > 0
          ? summarizeThinking(accumulatedThinking.join('\n---\n'))
          : null,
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

    const announcedSet = new Set(response.announcedToolCallIds || []);
    for (const call of toolCalls) {
      if (!announcedSet.has(call.id)) {
        emit({ type: 'tool_call_start', id: call.id, name: call.function?.name, args: null });
      }
    }

    if (toolCalls.length > 1) {
      const allReadOnly = toolCalls.every(tc => READ_ONLY_TOOLS.has(tc.function?.name));
      const targets = new Set(toolCalls.map(tc => {
        try { return JSON.parse(tc.function?.arguments || '{}').path || ''; }
        catch { return ''; }
      }));
      const allDifferentTargets = targets.size === toolCalls.length;

      if (allReadOnly && allDifferentTargets) {
        const results = await Promise.all(toolCalls.map(async (call) => {
          const name = call.function?.name;
          const argStr = call.function?.arguments ?? '{}';
          emit({ type: 'tool_call_args', id: call.id, args: tryParse(argStr) });
          const startedAt = Date.now();
          const result = await executeTool({ name, args: argStr, sessionId });
          const durationMs = Date.now() - startedAt;
          return { call, name, argStr, result, durationMs };
        }));
        for (const { call, name, argStr, result, durationMs } of results) {
          const key = callKey(name, argStr);
          callHistory.push({ name, key, iter });
          const resultText = result.ok ? formatResult(result.result) : buildErrorFeedback(name, result.error);
          emit({ type: 'tool_call_result', id: call.id, ok: result.ok, result: result.ok ? result.result : { error: result.error }, duration: durationMs });
          if (result.ok) consecutiveFailures = 0;
          else consecutiveFailures++;
          working.push({ role: 'tool', tool_call_id: call.id, content: resultText });
        }
        continue;
      }
    }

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
          thinkingSummary: accumulatedThinking.length > 0
            ? summarizeThinking(accumulatedThinking.join('\n---\n'))
            : null,
          usage: totalUsage.total_tokens > 0 ? totalUsage : response.usage,
          iterations: iter + 1,
          messages: working,
          loop: { kind: 'exact', tool: name },
        };
      }

      if (detectFrequencyLoop(callHistory)) {
        emit({ type: 'loop_warning', tool: name, count: TOOL_FREQUENCY_LIMIT });
      }

      emit({ type: 'tool_call_args', id: call.id, args: tryParse(argStr) });
      const startedAt = Date.now();
      const result = await executeTool({ name, args: argStr, sessionId });
      const durationMs = Date.now() - startedAt;

      const resultText = result.ok
        ? formatResult(result.result)
        : buildErrorFeedback(name, result.error);

      emit({ type: 'tool_call_result', id: call.id, ok: result.ok, result: result.ok ? result.result : { error: result.error }, duration: durationMs });

      if (result.ok) {
        consecutiveFailures = 0;
      } else {
        consecutiveFailures++;
        if (consecutiveFailures >= CONSECUTIVE_FAILURE_LIMIT) {
          const stepBack = [
            `STOP. You have failed ${CONSECUTIVE_FAILURE_LIMIT} tool calls in a row.`,
            'Take a step back. Re-read the relevant files with read_file to see their actual contents.',
            'Do NOT retry the same approach. Rethink what you are trying to do and try a different strategy.',
          ].join(' ');
          working.push({ role: 'tool', tool_call_id: call.id, content: `${resultText}\n\n⚠️ ${stepBack}` });
          consecutiveFailures = 0;
          emit({ type: 'warning', subtype: 'consecutive_failures', count: CONSECUTIVE_FAILURE_LIMIT, agent: agentName });
          continue;
        }
      }

      const sig = callSignature(name, argStr);
      if (sig === consecutiveSimilar.signature) consecutiveSimilar.count++;
      else consecutiveSimilar = { signature: sig, count: 1 };

      if (consecutiveSimilar.count >= SIMILAR_CALL_THRESHOLD) {
        working.push({ role: 'tool', tool_call_id: call.id, content: resultText });
        working.push({ role: 'user', content: `[system] WARNING: ${SIMILAR_CALL_THRESHOLD} consecutive calls to ${name} targeting the same resource. You appear stuck. STOP and try a completely different approach.` });
        emit({ type: 'loop_warning', subtype: 'consecutive_similar', tool: name, count: consecutiveSimilar.count });
        consecutiveSimilar.count = 0;
        continue;
      }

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
    thinkingSummary: accumulatedThinking.length > 0
      ? summarizeThinking(accumulatedThinking.join('\n---\n'))
      : null,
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
  return JSON.stringify(result, null, 2).slice(0, AGENTIC_LOOP.RESULT_SLICE_LIMIT);
}

function buildErrorFeedback(toolName, error) {
  const msg = `Error from ${toolName}: ${error}`;
  if (toolName === 'edit_file' && /not found|oldText/i.test(error || '')) {
    return msg + '\nYour oldText did not match the file contents. You MUST call read_file on this file to see the actual content before retrying. Do NOT guess — re-read first.';
  }
  return msg + '\nConsider an alternate approach or ask the user.';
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
