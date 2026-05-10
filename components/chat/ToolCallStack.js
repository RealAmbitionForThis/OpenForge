'use client';

import { useStore } from '../../lib/store.js';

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

export function ToolCallGroup({ groupId, calls }) {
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

export function ToolCallStack({ toolCalls }) {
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
