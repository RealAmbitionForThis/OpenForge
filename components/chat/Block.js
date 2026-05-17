'use client';

import { useState } from 'react';
import { useStore } from '../../lib/store.js';
import { Markdown } from './Markdown.js';
import { ToolCard } from './ToolCard.js';
import { StreamedJsonView, isJsonSchema, looksLikeJson } from './StreamedJsonView.js';

const EXPAND_BY_DEFAULT = new Set(['coder']);

const ROLE_ACCENT = {
  user: { accent: 'rgba(99,102,241,0.6)', label: 'you' },
  assistant: { accent: 'transparent', label: 'assistant' },
  system: { accent: '#ef4444', label: 'system' },
};

function getTextContent(block) {
  if (Array.isArray(block.segments) && block.segments.length > 0) {
    return block.segments.filter((s) => s.type === 'text').map((s) => s.content || '').join('');
  }
  return block.content || '';
}

function shouldRenderAsJson(block) {
  if (isJsonSchema(block.schema)) return true;
  return looksLikeJson(getTextContent(block));
}

export function Block({ block }) {
  if (block.type === 'agent') return <AgentBlock block={block} />;
  return <MessageBlock block={block} />;
}

function BlockShell({ accent, streaming, isAlignEnd, children }) {
  return (
    <article
      style={{
        position: 'relative',
        alignSelf: isAlignEnd ? 'flex-end' : 'stretch',
        maxWidth: 720,
        width: '100%',
        background: 'var(--bg-block)',
        border: 'var(--border-faint)',
        borderLeft: `3px solid ${accent}`,
        borderRadius: 'var(--radius-card)',
        padding: 'var(--space-4)',
        color: 'var(--text-body)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-2)',
        minHeight: streaming ? 56 : undefined,
        animation: 'forge-fade-in 150ms ease-out',
        contain: 'layout',
        overflowWrap: 'break-word',
        wordBreak: 'break-word',
        transition: 'background-color 200ms ease-out',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-block-hover)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg-block)'; }}
    >
      {children}
    </article>
  );
}

function AgentBlock({ block }) {
  const [collapsed, setCollapsed] = useState(!EXPAND_BY_DEFAULT.has(block.name));
  const streamingId = useStore((s) => s.streamingMessageId);

  const isStreaming = streamingId === block.id;
  const color = block.color || 'var(--color-accent)';

  return (
    <BlockShell accent={color} streaming={isStreaming}>
      <BlockHeader
        color={color}
        name={block.label || block.name}
        streaming={isStreaming}
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
      />

      {!collapsed && (
        shouldRenderAsJson(block) ? (
          <JsonBody block={block} />
        ) : (
          <SegmentedBody block={block} streaming={isStreaming} cursorColor={color} />
        )
      )}
    </BlockShell>
  );
}

function MessageBlock({ block }) {
  const streamingId = useStore((s) => s.streamingMessageId);

  const role = block.role || 'assistant';
  const accent = (ROLE_ACCENT[role] || ROLE_ACCENT.assistant).accent;
  const isStreaming = streamingId === block.id;
  const isAssistant = role === 'assistant';
  const renderAsJson = isAssistant && shouldRenderAsJson(block);

  return (
    <BlockShell accent={accent} streaming={isStreaming} isAlignEnd={role === 'user'}>
      <RoleLabel role={role} />

      {renderAsJson ? (
        <JsonBody block={block} />
      ) : isAssistant ? (
        <SegmentedBody block={block} streaming={isStreaming} cursorColor="var(--color-accent)" />
      ) : (
        block.content && (
          <div
            style={{
              fontSize: 'var(--font-size-body)',
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap',
              color: 'var(--text-body)',
            }}
          >
            {block.content}
          </div>
        )
      )}
    </BlockShell>
  );
}

function BlockHeader({ color, name, streaming, collapsed, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      style={{
        background: 'transparent',
        border: 'none',
        padding: 0,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        userSelect: 'none',
        color: 'inherit',
        font: 'inherit',
      }}
    >
      <span
        aria-hidden
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: color,
          flexShrink: 0,
          animation: streaming ? 'forge-blink 1.5s ease-in-out infinite' : 'none',
        }}
      />
      <span
        style={{
          color,
          fontSize: 'var(--font-size-name)',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          fontFamily: 'var(--font-mono)',
        }}
      >
        {name}
      </span>
      {streaming && (
        <span aria-label="streaming" className="forge-streaming-dots" style={{ color }}>
          <span /><span /><span />
        </span>
      )}
      <span style={{ marginLeft: 'auto', color: 'var(--text-meta)', fontSize: 'var(--font-size-meta)' }}>
        {collapsed ? '▶' : '▼'}
      </span>
    </button>
  );
}

function RoleLabel({ role }) {
  const config = ROLE_ACCENT[role] || ROLE_ACCENT.assistant;
  return (
    <div
      style={{
        fontSize: 'var(--font-size-meta)',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        color: 'var(--text-meta)',
        fontFamily: 'var(--font-mono)',
      }}
    >
      {config.label}
    </div>
  );
}

function JsonBody({ block }) {
  const content = getTextContent(block);
  const toolCalls = block.toolCalls || [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {toolCalls.map((tc) => <ToolCard key={tc.id} toolCall={tc} />)}
      <StreamedJsonView content={content} schema={block.schema} status={block.status} />
    </div>
  );
}

function SegmentedBody({ block, streaming, cursorColor }) {
  const segments = block.segments || [];
  const toolCallsById = {};
  for (const tc of block.toolCalls || []) toolCallsById[tc.id] = tc;

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {segments.map((seg, i) => {
        if (seg.type === 'thinking') {
          if (!seg.content) return null;
          return (
            <span key={`thinking_${i}`} className="thinking-inline">{seg.content}</span>
          );
        }
        if (seg.type === 'text') {
          if (!seg.content) return null;
          return (
            <div
              key={`text_${i}`}
              style={{
                color: 'var(--text-body)',
                fontSize: 'var(--font-size-body)',
                lineHeight: 1.6,
                overflowWrap: 'break-word',
                wordBreak: 'break-word',
              }}
            >
              <Markdown>{seg.content}</Markdown>
            </div>
          );
        }
        const tc = toolCallsById[seg.id];
        if (!tc) return null;
        return <ToolCard key={tc.id} toolCall={tc} />;
      })}
      {streaming && segments.length === 0 && (
        <span style={{ color: 'var(--text-meta)', fontSize: 'var(--font-size-meta)', fontStyle: 'italic' }}>
          Waiting for response…
        </span>
      )}
      {streaming && (
        <span
          aria-hidden
          style={{
            display: 'inline-block',
            width: 6,
            height: 14,
            background: cursorColor,
            marginTop: 2,
            animation: 'forge-blink 1s steps(2) infinite',
          }}
        />
      )}
    </div>
  );
}
