import { countTokens } from './context.js';

const COMPACTION_THRESHOLD = 0.7;
const KEEP_RECENT = 3;

export function shouldCompact(messages, budget) {
  return countTokens(messages) > budget * COMPACTION_THRESHOLD;
}

export async function compactMessages(messages, budget, summarizer) {
  if (!shouldCompact(messages, budget)) return messages;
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

  return [
    ...systemMessages,
    {
      role: 'system',
      content: `[Previous conversation compacted]\n${summary}`,
    },
    ...recent,
  ];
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

export const COMPACTION_CONFIG = { threshold: COMPACTION_THRESHOLD, keepRecent: KEEP_RECENT };
