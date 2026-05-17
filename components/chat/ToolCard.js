'use client';

import { useStore } from '../../lib/store.js';

const STATUS_COLOR = {
  complete: '#22c55e',
  failed: '#ef4444',
  running: '#f59e0b',
};

function summarizeArgs(args) {
  if (args == null) return '';
  if (typeof args === 'string') return args.slice(0, 120);
  try {
    const flat = JSON.stringify(args);
    return flat.length > 120 ? flat.slice(0, 117) + '…' : flat;
  } catch {
    return '';
  }
}

function formatDuration(ms) {
  if (ms == null) return null;
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function ToolCard({ toolCall }) {
  const expanded = useStore((s) => !!s.expandedToolCalls[toolCall.id]);
  const toggle = useStore((s) => s.toggleToolCall);
  const status = toolCall.status || 'running';
  const statusColor = STATUS_COLOR[status] || '#71717a';
  const isRunning = status === 'running';
  const duration = formatDuration(toolCall.duration);

  return (
    <div
      style={{
        margin: 'var(--space-3) 0',
        background: 'var(--bg-tool-card)',
        border: 'var(--border-faint)',
        borderRadius: 'var(--radius-card)',
        padding: 'var(--space-3) var(--space-4)',
        fontFamily: 'var(--font-mono)',
        color: 'var(--text-section)',
        animation: 'forge-slide-down 100ms ease-out',
      }}
    >
      <button
        type="button"
        onClick={() => toggle(toolCall.id)}
        style={{
          background: 'transparent',
          border: 'none',
          color: 'inherit',
          font: 'inherit',
          cursor: 'pointer',
          padding: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
          width: '100%',
          textAlign: 'left',
        }}
      >
        <StatusDot color={statusColor} running={isRunning} status={status} />
        <span style={{ color: 'var(--text-body)', fontSize: 13 }}>{toolCall.name}</span>
        <span
          style={{
            color: 'var(--text-meta)',
            fontSize: 12,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            flex: 1,
            minWidth: 0,
          }}
        >
          {summarizeArgs(toolCall.args)}
        </span>
        {duration && (
          <span style={{ color: 'var(--text-meta)', fontSize: 'var(--font-size-meta)', marginLeft: 'auto' }}>
            {duration}
          </span>
        )}
      </button>

      {expanded && (
        <div
          style={{
            marginTop: 'var(--space-3)',
            paddingTop: 'var(--space-3)',
            borderTop: '1px solid rgba(255,255,255,0.04)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
          }}
        >
          <ArgsBlock args={toolCall.args} />
          <ResultBlock result={toolCall.result} />
        </div>
      )}
    </div>
  );
}

function StatusDot({ color, running, status }) {
  if (running) {
    return (
      <span
        aria-label="running"
        style={{
          width: 12,
          height: 12,
          borderRadius: '50%',
          border: `2px solid ${color}44`,
          borderTopColor: color,
          flexShrink: 0,
          animation: 'forge-spin 0.8s linear infinite',
        }}
      />
    );
  }
  return (
    <span
      aria-label={status}
      style={{
        width: 12,
        height: 12,
        borderRadius: '50%',
        background: color,
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#0a0a0f',
        fontSize: 10,
        fontWeight: 700,
        lineHeight: 1,
      }}
    >
      {status === 'failed' ? '×' : '✓'}
    </span>
  );
}

function ArgsBlock({ args }) {
  if (args == null) {
    return (
      <div>
        <Label>args</Label>
        <div style={{ color: 'var(--text-meta)', fontStyle: 'italic', fontSize: 12 }}>args pending…</div>
      </div>
    );
  }
  const text = typeof args === 'string' ? args : safeStringify(args);
  return (
    <div>
      <Label>args</Label>
      <Pre maxHeight={240}>{text}</Pre>
    </div>
  );
}

function ResultBlock({ result }) {
  if (result == null) return null;
  const text = typeof result === 'string' ? result : safeStringify(result);
  return (
    <div>
      <Label>result</Label>
      <Pre maxHeight={320}>{text}</Pre>
    </div>
  );
}

function Label({ children }) {
  return (
    <div
      style={{
        color: 'var(--text-meta)',
        fontSize: 'var(--font-size-meta)',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        marginBottom: 4,
      }}
    >
      {children}
    </div>
  );
}

function Pre({ children, maxHeight }) {
  return (
    <pre
      style={{
        margin: 0,
        padding: '8px 10px',
        background: 'rgba(0,0,0,0.25)',
        borderRadius: 'var(--radius-chip)',
        color: 'var(--text-body)',
        fontSize: 12,
        fontFamily: 'var(--font-mono)',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        overflowWrap: 'break-word',
        maxHeight,
        overflow: 'auto',
      }}
    >
      {children}
    </pre>
  );
}

function safeStringify(value) {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}
