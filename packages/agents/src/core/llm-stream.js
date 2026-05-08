// Parse an OpenAI-compatible SSE stream into { content, thinking, toolCalls, usage }.
//
// `profile` is the active model profile (or null/undefined to default to qwen-style
// reasoning_content tracking + no in-content think-tag stripping). When the
// profile uses thinking.format='generic' we pull <think>...</think> out of the
// content channel into the thinking channel as the stream lands.
export async function parseSSEStream(body, onToken, profile = null) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullContent = '';
  let fullThinking = '';
  let toolCalls = [];
  let usage = null;
  let stopped = false;

  const format = profile?.thinking?.format || 'qwen';
  const stripGenericInline = format === 'generic';

  while (!stopped) {
    const { done, value } = await reader.read();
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
            if (tc.function?.arguments) toolCalls[idx].function.arguments += tc.function.arguments;
          }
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

  return {
    content: fullContent,
    thinking: fullThinking || null,
    toolCalls: toolCalls.filter(Boolean),
    usage,
  };
}
