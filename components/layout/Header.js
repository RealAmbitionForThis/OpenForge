'use client';

import { useEffect, useState } from 'react';
import { useStore } from '../../lib/store.js';
import { useHealthCheck } from '../../hooks/useHealthCheck.js';

function AutoModeToggle() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/config')
      .then((r) => r.json())
      .then((cfg) => {
        setEnabled(!!cfg?.auto_mode?.enabled);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const toggle = async () => {
    const next = !enabled;
    setEnabled(next);
    try {
      await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auto_mode: { enabled: next } }),
      });
    } catch {
      setEnabled(!next);
    }
  };

  if (loading) return null;

  return (
    <button
      onClick={toggle}
      title="Auto mode: orchestrator + QA agents run hands-free"
      style={{
        padding: '2px 8px',
        background: enabled ? 'rgba(34,197,94,0.15)' : 'rgba(255,255,255,0.04)',
        color: enabled ? '#22c55e' : '#71717a',
        border: '1px solid ' + (enabled ? 'rgba(34,197,94,0.4)' : 'rgba(255,255,255,0.1)'),
        borderRadius: 4,
        fontSize: 11,
        fontWeight: 600,
        cursor: 'pointer',
      }}
    >
      auto: {enabled ? 'ON' : 'off'}
    </button>
  );
}

export function Header() {
  useHealthCheck();
  const isConnected = useStore((s) => s.isConnected);
  const modelName = useStore((s) => s.modelName);
  const isTestMode = useStore((s) => s.isTestMode);
  const profileDisplayName = useStore((s) => s.profileDisplayName);
  const profileMismatch = useStore((s) => s.profileMismatch);
  const currentPhase = useStore((s) => s.currentPhase);
  const codingMode = useStore((s) => s.codingMode);
  const mode = useStore((s) => s.mode);

  const headlineModel = profileDisplayName || modelName || 'disconnected';

  return (
    <header style={{ height: 48, borderBottom: 'var(--border-faint)', background: 'var(--color-bg)', padding: '0 var(--space-4)', display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
        <span style={{ width: 8, height: 8, borderRadius: 999, background: isConnected ? '#22c55e' : '#ef4444' }} />
        <span style={{ color: 'var(--text-body)', fontSize: 'var(--font-size-section)', fontFamily: 'var(--font-mono)' }}>{headlineModel}</span>
        {profileMismatch && (
          <span title="Loaded model doesn't match any profile" style={{ background: '#eab308', color: 'var(--color-bg)', padding: '1px 6px', borderRadius: 'var(--radius-chip)', fontSize: 10, fontWeight: 700 }}>
            PROFILE MISMATCH
          </span>
        )}
      </div>

      {isTestMode && (
        <span style={{ background: '#eab308', color: 'var(--color-bg)', padding: '2px var(--space-2)', borderRadius: 'var(--radius-chip)', fontSize: 'var(--font-size-meta)', fontWeight: 700, letterSpacing: 0.5 }}>
          TEST MODE
        </span>
      )}

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 'var(--space-4)', color: 'var(--text-section)', fontSize: 'var(--font-size-name)' }}>
        <AutoModeToggle />
        <span>mode: <span style={{ color: 'var(--text-body)' }}>{mode}</span></span>
        <span>coding: <span style={{ color: 'var(--text-body)' }}>{codingMode}</span></span>
        {currentPhase && <span>phase: <span style={{ color: 'var(--text-body)' }}>{currentPhase}</span></span>}
      </div>
    </header>
  );
}
