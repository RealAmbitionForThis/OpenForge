'use client';

import { useStore } from '../../lib/store.js';

function statusColor(status) {
  switch (status) {
    case 'running': return '#22c55e';
    case 'pending': return '#71717a';
    case 'complete': return '#3b82f6';
    case 'timeout': return '#ef4444';
    case 'aborted': return '#f59e0b';
    case 'error': return '#ef4444';
    default: return '#a1a1aa';
  }
}

function fmtElapsed(ms) {
  if (ms == null) return '-';
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}m ${s}s`;
}

export function OperationPanel() {
  const open = useStore((s) => s.monitorPanelOpen);
  const toggle = useStore((s) => s.toggleMonitorPanel);
  const monitor = useStore((s) => s.monitor);

  if (!open) return null;

  const ops = monitor?.activeOperations || [];
  const memory = monitor?.memory;
  const llm = monitor?.llm;

  return (
    <div style={{
      position: 'fixed', bottom: 36, right: 16, width: 460, maxHeight: 480,
      background: '#0d0d12', border: '1px solid rgba(255,255,255,0.12)',
      borderRadius: 8, color: '#e4e4e7', fontFamily: 'monospace', fontSize: 12,
      boxShadow: '0 12px 36px rgba(0,0,0,0.45)', zIndex: 90, overflow: 'hidden',
      display: 'flex', flexDirection: 'column',
    }}>
      <div style={{ padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontWeight: 600 }}>Active Operations</span>
        <button onClick={toggle} type="button" style={{ background: 'transparent', border: 'none', color: '#a1a1aa', cursor: 'pointer', fontSize: 14 }}>×</button>
      </div>
      <div style={{ padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,0.06)', color: '#a1a1aa' }}>
        {memory && <span>ram {memory.heapUsed}/{memory.thresholdMb}MB</span>}
        {llm && (
          <span style={{ marginLeft: 12 }}>
            llm <span style={{ color: llm.connected ? '#22c55e' : '#ef4444' }}>{llm.connected ? 'up' : 'down'}</span>
          </span>
        )}
      </div>
      <div style={{ overflowY: 'auto', flex: 1, padding: '4px 8px' }}>
        {ops.length === 0 && <div style={{ padding: 12, color: '#71717a' }}>No active operations.</div>}
        {ops.map((op) => (
          <div key={op.id} style={{ padding: '6px 8px', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ color: statusColor(op.status), fontWeight: 600 }}>● {op.name}</span>
              <span style={{ color: '#a1a1aa' }}>{fmtElapsed(op.elapsed)}</span>
            </div>
            {op.lastDetail && (
              <div style={{ color: '#71717a', marginTop: 2, paddingLeft: 14 }}>
                {Object.entries(op.lastDetail).slice(0, 3).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' ')}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
