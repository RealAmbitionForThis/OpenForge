'use client';

import { useState } from 'react';
import { useStore } from '../../lib/store.js';
import { Markdown } from './Markdown.js';
import { ToolCallStack, ToolCallGroup, groupSegments } from './ToolCallStack.js';

const EXPAND_BY_DEFAULT = new Set(['coder']);

export function AgentBlock({ agent }) {
  const [collapsed, setCollapsed] = useState(!EXPAND_BY_DEFAULT.has(agent.name));
  const streamingId = useStore((s) => s.streamingMessageId);
  const expandedThinking = useStore((s) => s.expandedThinking);
  const toggleThinking = useStore((s) => s.toggleThinking);

  const isStreaming = streamingId === agent.id;
  const color = agent.color || '#6366f1';
  const thinkingExpanded = expandedThinking[agent.id];

  return (
    <div style={{
      borderLeft: `3px solid ${color}`,
      padding: '10px 14px',
      marginBottom: 4,
      maxWidth: 720,
      alignSelf: 'flex-start',
      background: '#141420',
      borderRadius: '0 8px 8px 0',
      border: `1px solid rgba(255,255,255,0.08)`,
      borderLeftWidth: 3,
      borderLeftColor: color,
    }}>
      <div
        onClick={() => setCollapsed(!collapsed)}
        style={{
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          userSelect: 'none',
        }}
      >
        <span style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: color,
          display: 'inline-block',
          flexShrink: 0,
          animation: isStreaming ? 'forge-blink 1.5s ease-in-out infinite' : 'none',
        }} />
        <span style={{
          fontWeight: 600,
          color,
          fontSize: 12,
          textTransform: 'uppercase',
          letterSpacing: '0.03em',
          fontFamily: 'monospace',
        }}>
          {agent.label || agent.name}
        </span>
        {isStreaming && (
          <span style={{
            width: 14,
            height: 14,
            border: `2px solid ${color}44`,
            borderTopColor: color,
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
            flexShrink: 0,
          }} />
        )}
        <span style={{
          marginLeft: 'auto',
          color: '#71717a',
          fontSize: 11,
        }}>
          {collapsed ? '▶' : '▼'}
        </span>
      </div>

      {!collapsed && (
        <div style={{ marginTop: 8 }}>
          {agent.thinking && (
            <div style={{ marginBottom: 6 }}>
              <button
                onClick={(e) => { e.stopPropagation(); toggleThinking(agent.id); }}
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
                {thinkingExpanded ? '▼ Thinking' : '▶ Thinking...'}
              </button>
              {thinkingExpanded && (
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
                }}>{agent.thinking}</pre>
              )}
            </div>
          )}

          {agent.segments && agent.segments.length > 0 ? (
            <AgentSegmentedBody agent={agent} />
          ) : (
            <>
              {agent.toolCalls && agent.toolCalls.length > 0 && (
                <ToolCallStack toolCalls={agent.toolCalls} />
              )}
              {agent.content && (
                <div style={{ color: '#e4e4e7', fontSize: 14, lineHeight: 1.6 }}>
                  <Markdown>{agent.content}</Markdown>
                </div>
              )}
            </>
          )}

          {isStreaming && (
            <span style={{
              display: 'inline-block',
              width: 6,
              height: 14,
              background: color,
              marginLeft: 2,
              animation: 'forge-blink 1s steps(2) infinite',
            }} />
          )}
        </div>
      )}

      <style jsx global>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

function AgentSegmentedBody({ agent }) {
  const toolCallsById = {};
  for (const tc of agent.toolCalls || []) toolCallsById[tc.id] = tc;
  const entries = groupSegments(agent.segments, toolCallsById);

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
    </>
  );
}
