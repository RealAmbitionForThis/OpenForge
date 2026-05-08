'use client';

import { useEffect, useState } from 'react';

export function LearnedRulesPanel() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lastAction, setLastAction] = useState(null);

  const refresh = async () => {
    try {
      const res = await fetch('/api/rules');
      const json = await res.json();
      setData(json);
    } catch (err) {
      setData({ error: err.message });
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const removeOne = async (rule) => {
    setBusy(true);
    try {
      await fetch('/api/rules', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rule }),
      });
      setLastAction({ type: 'removed', rule });
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const clearAll = async () => {
    if (!confirm('Remove ALL learned rules from .forge/context.md?')) return;
    setBusy(true);
    try {
      await fetch('/api/rules', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      setLastAction({ type: 'cleared' });
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const runCleanup = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cleanup' }),
      });
      const json = await res.json();
      setLastAction({ type: 'cleanup', summary: json });
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return <div style={panelStyle}><div style={{ color: '#71717a', fontSize: 12 }}>Loading…</div></div>;
  }
  const rules = data.rules || [];
  const overflow = !!data.overflow;

  return (
    <div id="learned-rules" style={panelStyle}>
      <div style={headerStyle}>
        <h2 style={{ margin: 0, fontSize: 14, color: '#e4e4e7' }}>Learned Rules</h2>
        <span style={{ color: '#71717a', fontSize: 11 }}>
          {rules.length} rule{rules.length === 1 ? '' : 's'} · context {data.contextTokens} tok
          {overflow && <span style={{ color: '#eab308', marginLeft: 8 }}>⚠ over {data.softCap} soft cap</span>}
        </span>
      </div>

      {rules.length === 0 ? (
        <div style={{ color: '#71717a', fontSize: 12 }}>
          No rules yet. They appear here when you correct the assistant ("no don't use console.log, use the logger").
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 280, overflow: 'auto' }}>
          {rules.map((r) => (
            <div key={r} style={ruleRow}>
              <span style={{ flex: 1, color: '#e4e4e7', fontSize: 12 }}>{r}</span>
              <button onClick={() => removeOne(r)} disabled={busy} style={removeBtn}>×</button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
        <button onClick={runCleanup} disabled={busy || rules.length === 0} style={primaryBtn}>
          {busy ? 'Working…' : 'Review with council'}
        </button>
        <button onClick={clearAll} disabled={busy || rules.length === 0} style={dangerBtn}>
          Clear all
        </button>
        <button onClick={refresh} disabled={busy} style={secondaryBtn}>Refresh</button>
        {data.cleanupEligible && (
          <span style={{ color: '#eab308', fontSize: 11, alignSelf: 'center' }}>
            Cleanup eligible
          </span>
        )}
      </div>

      {lastAction?.type === 'cleanup' && lastAction.summary?.ok && (
        <div style={{ marginTop: 6, color: '#a1a1aa', fontSize: 11 }}>
          Cleanup: kept {lastAction.summary.kept?.length || 0}, dropped {lastAction.summary.dropped?.length || 0}, merged {lastAction.summary.merged?.length || 0}
        </div>
      )}
    </div>
  );
}

const panelStyle = {
  background: '#141420',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: 8,
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
};
const headerStyle = { display: 'flex', alignItems: 'baseline', gap: 12 };
const ruleRow = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '4px 8px',
  background: '#0a0a0f',
  border: '1px solid rgba(255,255,255,0.05)',
  borderRadius: 4,
};
const primaryBtn = { padding: '6px 12px', background: '#6366f1', color: 'white', border: 'none', borderRadius: 4, fontSize: 12, cursor: 'pointer' };
const dangerBtn = { padding: '6px 12px', background: 'transparent', color: '#ef4444', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 4, fontSize: 12, cursor: 'pointer' };
const secondaryBtn = { padding: '6px 12px', background: 'rgba(255,255,255,0.06)', color: '#e4e4e7', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 4, fontSize: 12, cursor: 'pointer' };
const removeBtn = { padding: '0 8px', background: 'transparent', color: '#71717a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 3, fontSize: 14, lineHeight: '20px', cursor: 'pointer' };
