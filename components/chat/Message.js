'use client';

import { useStore } from '../../lib/store.js';
import { Markdown } from './Markdown.js';
import { ToolCallStack, ToolCallGroup, groupSegments } from './ToolCallStack.js';

const COLORS = {
  user: { bg: 'rgba(99,102,241,0.12)', border: 'rgba(99,102,241,0.4)', label: 'you' },
  assistant: { bg: '#141420', border: 'rgba(255,255,255,0.08)', label: 'assistant' },
  system: { bg: 'rgba(239,68,68,0.08)', border: 'rgba(239,68,68,0.3)', label: 'system' },
};

export function Message({ message }) {
  const colors = COLORS[message.role] || COLORS.assistant;
  const expanded = useStore((s) => s.expandedThinking[message.id]);
  const toggleThinking = useStore((s) => s.toggleThinking);

  return (
    <div style={{
      background: colors.bg,
      border: '1px solid ' + colors.border,
      borderRadius: 8,
      padding: '12px 14px',
      maxWidth: 720,
      alignSelf: message.role === 'user' ? 'flex-end' : 'flex-start',
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
    }}>
      <div style={{ color: '#71717a', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1 }}>
        {colors.label}
      </div>

      {message.thinking && (
        <div>
          <button
            onClick={() => toggleThinking(message.id)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#71717a',
              fontSize: 11,
              cursor: 'pointer',
              padding: 0,
              fontStyle: 'italic',
            }}
          >
            {expanded ? '▼ Thinking' : '▶ Thinking...'} ({Math.ceil(message.thinking.length / 80) * 0.1}s)
          </button>
          {expanded && (
            <pre style={{
              marginTop: 6,
              padding: '8px 12px',
              background: 'rgba(255,255,255,0.03)',
              borderRadius: 4,
              color: '#a1a1aa',
              fontSize: 12,
              fontStyle: 'italic',
              whiteSpace: 'pre-wrap',
              maxHeight: 240,
              overflow: 'auto',
            }}>{message.thinking}</pre>
          )}
        </div>
      )}

      {message.role === 'assistant' && message.segments && message.segments.length > 0 ? (
        <SegmentedBody message={message} />
      ) : (
        <>
          {message.toolCalls && message.toolCalls.length > 0 && (
            <ToolCallStack toolCalls={message.toolCalls} />
          )}

          {message.content && (
            message.role === 'assistant' ? (
              <div style={{ color: '#e4e4e7', fontSize: 14, lineHeight: 1.6 }}>
                <Markdown>{message.content}</Markdown>
                <StreamingCursor messageId={message.id} />
              </div>
            ) : (
              <div style={{ color: '#e4e4e7', fontSize: 14, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                {message.content}
                <StreamingCursor messageId={message.id} />
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}


function SegmentedBody({ message }) {
  const toolCallsById = {};
  for (const tc of message.toolCalls || []) toolCallsById[tc.id] = tc;
  const entries = groupSegments(message.segments, toolCallsById);

  return (
    <>
      {entries.map((entry, idx) => {
        if (entry.kind === 'text') {
          return (
            <div key={entry.key} style={{ color: '#e4e4e7', fontSize: 14, lineHeight: 1.6 }}>
              <Markdown>{entry.content}</Markdown>
            </div>
          );
        }
        if (entry.kind === 'tool') {
          return <ToolCallStack key={entry.call.id} toolCalls={[entry.call]} />;
        }
        return <ToolCallGroup key={entry.id} groupId={entry.id} calls={entry.calls} />;
      })}
      <StreamingCursor messageId={message.id} />
    </>
  );
}


function StreamingCursor({ messageId }) {
  const streamingId = useStore((s) => s.streamingMessageId);
  if (streamingId !== messageId) return null;
  return <span style={{ display: 'inline-block', width: 6, height: 14, background: '#6366f1', marginLeft: 2, animation: 'forge-blink 1s steps(2) infinite' }} />;
}
