'use client';

import { useStore } from '../../lib/store.js';

const EXAMPLES = [
  'Add input validation to /api/users',
  'Audit the auth system for race conditions',
  'Build a goal: notification system with retries',
];

export function EmptyState() {
  const setMode = useStore((s) => s.setMode);

  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 24,
      color: '#71717a',
      padding: 32,
    }}>
      <div style={{ textAlign: 'center' }}>
        <h1 style={{ color: '#e4e4e7', fontSize: 24, fontWeight: 500, margin: 0 }}>OpenForge</h1>
        <p style={{ marginTop: 8, fontSize: 13 }}>Local multi-agent coding framework. Pick a mode and ask.</p>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        {[
          { id: 'build', label: 'Build' },
          { id: 'plan', label: 'Plan' },
          { id: 'review', label: 'Review' },
          { id: 'audit', label: 'Audit' },
          { id: 'goal', label: 'Goal' },
        ].map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            style={{ padding: '6px 14px', borderRadius: 999, border: '1px solid rgba(255,255,255,0.12)', background: 'transparent', color: '#e4e4e7', fontSize: 12, cursor: 'pointer' }}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 540, width: '100%' }}>
        <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>Try</div>
        {EXAMPLES.map((e, i) => (
          <div
            key={i}
            style={{
              padding: '10px 14px',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 6,
              color: '#a1a1aa',
              fontSize: 13,
              background: 'rgba(255,255,255,0.02)',
            }}
          >
            {e}
          </div>
        ))}
      </div>
    </div>
  );
}
