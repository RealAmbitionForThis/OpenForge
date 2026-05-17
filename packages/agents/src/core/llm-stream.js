// Parse an OpenAI-compatible SSE stream into { content, thinking, toolCalls, usage }.
//
// `profile` is the active model profile (or null/undefined to default to qwen-style
// reasoning_content tracking + no in-content think-tag stripping). When the
// profile uses thinking.format='generic' we pull <think>...</think> out of the
// content channel into the thinking channel as the stream lands.
import { LoopDetector } from './loop-detector.js';
import { createLogger } from './log.js';

const log = createLogger('llm-stream');

export async function parseSSEStream(body, onToken, profile = null, options = {}) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullContent = '';
  let fullThinking = '';
  let toolCalls = [];
  let usage = null;
  let stopped = false;
  let loopTruncated = false;

  const { abortController = null, onToolCallStart = null } = options;
  const announcedIdx = new Set();

  const loopConfig = profile?.loopDetector;
  const detector = (loopConfig?.enabled !== false) ? new LoopDetector(loopConfig) : null;
  const toolArgDetector = (loopConfig?.enabled !== false) ? new LoopDetector(loopConfig) : null;

  const format = profile?.thinking?.format || 'qwen';
  const stripGenericInline = format === 'generic';
  const stripGemmaInline = format === 'gemma';

  while (!stopped) {
    let done, value;
    try {
      ({ done, value } = await reader.read());
    } catch (err) {
      if (err.name === 'AbortError') break;
      throw err;
    }
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') {
        stopped = true;
        break;
      }
      try {
        const parsed = JSON.parse(data);
        const delta = parsed.choices?.[0]?.delta;
        if (parsed.usage) usage = parsed.usage;
        if (!delta) continue;

        if (delta.content) {
          fullContent += delta.content;
          if (onToken) onToken(delta.content, 'content');

          if (detector) {
            const result = detector.feed(fullContent);
            if (result.looping) {
              log.warn(
                `[loop-detector] Repetition loop detected after ${fullContent.length} chars. ` +
                `Truncated to ${result.truncateAt} chars. Pattern: ${result.pattern.slice(0, 80)}...`
              );
              fullContent = fullContent.slice(0, result.truncateAt);
              loopTruncated = true;
              if (abortController) abortController.abort();
              stopped = true;
              break;
            }
          }
        }
        if (delta.reasoning_content) {
          fullThinking += delta.reasoning_content;
          if (onToken) onToken(delta.reasoning_content, 'thinking');
        }
        if (delta.tool_calls) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            if (!toolCalls[idx]) {
              toolCalls[idx] = {
                id: tc.id || `tc_${idx}`,
                type: 'function',
                function: { name: '', arguments: '' },
              };
            }
            if (tc.id) toolCalls[idx].id = tc.id;
            if (tc.function?.name) toolCalls[idx].function.name += tc.function.name;
            if (
              onToolCallStart
              && !announcedIdx.has(idx)
              && tc.id
              && toolCalls[idx].function.name
            ) {
              announcedIdx.add(idx);
              onToolCallStart({
                id: toolCalls[idx].id,
                name: toolCalls[idx].function.name,
                idx,
              });
            }
            if (tc.function?.arguments) {
              toolCalls[idx].function.arguments += tc.function.arguments;
              if (toolArgDetector) {
                const result = toolArgDetector.feed(toolCalls[idx].function.arguments);
                if (result.looping) {
                  log.warn(
                    `[loop-detector] Repetition loop in tool call arguments after ` +
                    `${toolCalls[idx].function.arguments.length} chars. ` +
                    `Tool: ${toolCalls[idx].function.name}. ` +
                    `Pattern: ${result.pattern.slice(0, 80)}...`
                  );
                  toolCalls[idx].function.arguments = toolCalls[idx].function.arguments.slice(0, result.truncateAt);
                  loopTruncated = true;
                  if (abortController) abortController.abort();
                  stopped = true;
                  break;
                }
              }
            }
          }
          if (stopped) break;
        }
      } catch {
        // Ignore unparseable SSE chunks (some servers emit prelude lines).
      }
    }
  }

  // For 'generic' thinking format, models emit <think>...</think> inline in
  // content rather than using reasoning_content. Move those segments into
  // the thinking channel after the stream finishes (callers expect them there).
  if (stripGenericInline && fullContent) {
    const matches = [...fullContent.matchAll(/<think>([\s\S]*?)<\/think>/g)];
    if (matches.length > 0) {
      fullThinking += (fullThinking ? '\n' : '') + matches.map((m) => m[1]).join('\n');
      fullContent = fullContent.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    }
  }

  // For 'gemma' thinking format, model emits <|channel>thought\n...<channel|>
  // inline in content. Extract into thinking channel.
  if (stripGemmaInline && fullContent) {
    const matches = [...fullContent.matchAll(/<\|channel>thought\n([\s\S]*?)<channel\|>/g)];
    if (matches.length > 0) {
      fullThinking += (fullThinking ? '\n' : '') + matches.map((m) => m[1]).join('\n');
      fullContent = fullContent.replace(/<\|channel>thought\n[\s\S]*?<channel\|>/g, '').trim();
    }
    fullContent = fullContent.replace(/<\|channel>thought\n<channel\|>/g, '').trim();
  }

  const announcedIds = [];
  for (const idx of announcedIdx) {
    const tc = toolCalls[idx];
    if (tc?.id) announcedIds.push(tc.id);
  }

  return {
    content: fullContent,
    thinking: fullThinking || null,
    toolCalls: toolCalls.filter(Boolean),
    usage,
    loopTruncated,
    announcedToolCallIds: announcedIds,
  };
}
