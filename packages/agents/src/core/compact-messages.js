import { countTokens } from './context.js';
import { COMPACTION } from '../constants/index.js';

const COMPACTION_THRESHOLD = COMPACTION.THRESHOLD;
const KEEP_RECENT = COMPACTION.KEEP_RECENT;
const MAX_TOOL_RESULT_TOKENS = COMPACTION.MAX_TOOL_RESULT_TOKENS;

export function shouldCompact(messages, inputBudget) {
  return countTokens(messages) > inputBudget * COMPACTION_THRESHOLD;
}

export async function compactMessages(messages, contextSize, maxTokens, summarizer) {
  const inputBudget = Math.max(contextSize - maxTokens, 1);
  if (!shouldCompact(messages, inputBudget)) return messages;
  if (messages.length <= KEEP_RECENT + 1) return messages;

  const systemMessages = messages.filter((m) => m.role === 'system');
  const nonSystem = messages.filter((m) => m.role !== 'system');
  const recent = nonSystem.slice(-KEEP_RECENT);
  const middle = nonSystem.slice(0, -KEEP_RECENT);

  if (middle.length === 0) return messages;

  let summary;
  try {
    summary = await summarizer(middle);
  } catch {
    summary = mechanicalCompact(middle);
  }

  // Ensure at least one user message survives compaction — vLLM/OpenAI API
  // requires a user message in every request.
  const hasUserMsg = recent.some((m) => m.role === 'user');
  let preserved = [];
  if (!hasUserMsg) {
    // Pull the LAST user message from the middle section before it gets summarized
    for (let i = middle.length - 1; i >= 0; i--) {
      if (middle[i].role === 'user') {
        preserved = [middle[i]];
        break;
      }
    }
  }

  return [
    ...systemMessages,
    {
      role: 'system',
      content: `[Previous conversation compacted]\n${summary}`,
    },
    ...preserved,
    ...recent.map(truncateToolResult),
  ];
}

function truncateToolResult(msg) {
  if (msg.role !== 'tool') return msg;
  const content = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
  if (countTokens(content) <= MAX_TOOL_RESULT_TOKENS) return msg;

  const truncated = content.slice(0, 2000) + '\n\n[...truncated ' + countTokens(content) + ' tokens → ' + MAX_TOOL_RESULT_TOKENS + '...]\n\n' + content.slice(-500);
  return { ...msg, content: truncated };
}

export function mechanicalCompact(messages) {
  const lines = messages.map((m) => {
    if (m.role === 'tool') {
      const preview = (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).slice(0, 100);
      return `- tool result (${m.tool_call_id || ''}): ${preview}...`;
    }
    if (m.role === 'assistant' && m.tool_calls) {
      return `- assistant called tools: ${m.tool_calls.map((tc) => tc.function?.name).join(', ')}`;
    }
    if (m.role === 'assistant') {
      return `- assistant: ${(m.content || '').slice(0, 80)}...`;
    }
    if (m.role === 'user') {
      return `- user: ${(m.content || '').slice(0, 80)}`;
    }
    return `- ${m.role}: (skipped)`;
  });
  return lines.join('\n');
}

export const COMPACTION_CONFIG = { threshold: COMPACTION_THRESHOLD, keepRecent: KEEP_RECENT, maxToolResultTokens: MAX_TOOL_RESULT_TOKENS };


export function trimOldToolResults(messages, inputBudget) {
  if (!inputBudget || countTokens(messages) < inputBudget * 0.5) return messages;
  const toolIndices = [];
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role === 'tool') toolIndices.push(i);
  }

  if (toolIndices.length <= 2) return messages;

  const trimSet = new Set(toolIndices.slice(0, -2));

  return messages.map((msg, i) => {
    if (!trimSet.has(i)) return msg;
    const content = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
    if (countTokens(content) <= 200) return msg; // small results stay
    const trimmed = content.slice(0, 300) + '\n[...trimmed — ' + countTokens(content) + ' tokens originally...]';
    return { ...msg, content: trimmed };
  });
}
