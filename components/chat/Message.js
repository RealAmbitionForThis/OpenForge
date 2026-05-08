'use client';

import { useStore } from '../../lib/store.js';
import { Markdown } from './Markdown.js';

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

// Walks message.segments in order, collapsing runs of 2+ consecutive tool
// segments into a single group. Single tool segments stay inline.
export function groupSegments(segments, toolCallsById) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length === 0) return;
    if (run.length >= 2) {
      const calls = run.map((s) => toolCallsById[s.id]).filter(Boolean);
      out.push({ kind: 'group', id: `group_${run[0].id}`, calls });
    } else {
      const call = toolCallsById[run[0].id];
      if (call) out.push({ kind: 'tool', call });
    }
    run = [];
  };
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s.type === 'tool') {
      run.push(s);
    } else {
      flush();
      out.push({ kind: 'text', content: s.content, key: `text_${i}` });
    }
  }
  flush();
  return out;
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

function ToolCallGroup({ groupId, calls }) {
  const expandedGroups = useStore((s) => s.expandedToolGroups);
  const toggleGroup = useStore((s) => s.toggleToolGroup);
  const expanded = expandedGroups[groupId];
  const totalDuration = calls.reduce((sum, c) => sum + (c.duration || 0), 0);
  const hasError = calls.some((c) => c.status === 'failed');
  const names = calls.map((c) => c.name).join(', ');

  return (
    <div data-testid="tool-group" data-group-id={groupId} style={{
      background: 'rgba(255,255,255,0.03)',
      border: '1px solid rgba(255,255,255,0.06)',
      borderRadius: 4,
      padding: '6px 10px',
      fontSize: 12,
      fontFamily: 'monospace',
      color: '#a1a1aa',
    }}>
      <button
        onClick={() => toggleGroup(groupId)}
        data-testid="tool-group-toggle"
        style={{ background: 'transparent', border: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}
      >
        <span style={{ color: hasError ? '#eab308' : '#71717a' }}>
          {hasError ? '⚠' : (expanded ? '▼' : '▶')}
        </span>
        <span style={{ color: '#e4e4e7' }} data-testid="tool-group-count">{calls.length} tool calls</span>
        <span style={{ color: '#71717a', fontSize: 11 }} data-testid="tool-group-names">({names})</span>
        {totalDuration > 0 && (
          <span style={{ color: '#71717a', marginLeft: 'auto' }} data-testid="tool-group-duration">{(totalDuration / 1000).toFixed(1)}s</span>
        )}
      </button>
      {expanded && (
        <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.04)' }}>
          <ToolCallStack toolCalls={calls} />
        </div>
      )}
    </div>
  );
}

function ToolCallStack({ toolCalls, messageId }) {
  const expandedToolCalls = useStore((s) => s.expandedToolCalls);
  const toggleToolCall = useStore((s) => s.toggleToolCall);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {toolCalls.map((tc) => {
        const expanded = expandedToolCalls[tc.id];
        return (
          <div key={tc.id} style={{
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.06)',
            borderRadius: 4,
            padding: '6px 10px',
            fontSize: 12,
            fontFamily: 'monospace',
            color: '#a1a1aa',
          }}>
            <button
              onClick={() => toggleToolCall(tc.id)}
              style={{ background: 'transparent', border: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}
            >
              <span style={{ color: tc.status === 'complete' ? '#22c55e' : tc.status === 'failed' ? '#ef4444' : '#eab308' }}>
                {tc.status === 'complete' ? '✓' : tc.status === 'failed' ? '✗' : '◐'}
              </span>
              <span style={{ color: '#e4e4e7' }}>{tc.name}</span>
              {tc.duration != null && (
                <span style={{ color: '#71717a', marginLeft: 'auto' }}>{(tc.duration / 1000).toFixed(1)}s</span>
              )}
            </button>
            {expanded && (
              <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ color: '#71717a', fontSize: 10 }}>args</div>
                <pre style={{ margin: '2px 0 8px 0', whiteSpace: 'pre-wrap' }}>{JSON.stringify(tc.args, null, 2)}</pre>
                {tc.result != null && (
                  <>
                    <div style={{ color: '#71717a', fontSize: 10 }}>result</div>
                    <pre style={{ margin: '2px 0 0 0', whiteSpace: 'pre-wrap' }}>{typeof tc.result === 'string' ? tc.result : JSON.stringify(tc.result, null, 2)}</pre>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StreamingCursor({ messageId }) {
  const streamingId = useStore((s) => s.streamingMessageId);
  if (streamingId !== messageId) return null;
  return <span style={{ display: 'inline-block', width: 6, height: 14, background: '#6366f1', marginLeft: 2, animation: 'forge-blink 1s steps(2) infinite' }} />;
}
