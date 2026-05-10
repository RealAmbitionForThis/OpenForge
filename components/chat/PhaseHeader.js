'use client';

const PHASE_COLORS = {
  understand: '#60a5fa',
  plan: '#a78bfa',
  execute: '#22c55e',
  review: '#f59e0b',
  council: '#ec4899',
  report: '#6366f1',
  verify: '#14b8a6',
};

export function PhaseHeader({ entry }) {
  const phaseName = (entry.name || '').split(':')[0];
  const color = PHASE_COLORS[phaseName] || '#6366f1';
  const isActive = entry.status === 'in_progress';

  return (
    <div style={{
      padding: '6px 0',
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      maxWidth: 720,
      alignSelf: 'flex-start',
    }}>
      <span style={{
        width: 6,
        height: 6,
        borderRadius: '50%',
        background: color,
        display: 'inline-block',
        flexShrink: 0,
        animation: isActive ? 'forge-blink 1.5s ease-in-out infinite' : 'none',
      }} />
      <span style={{
        color,
        fontSize: 11,
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        fontFamily: 'monospace',
      }}>
        {entry.label || phaseName}
      </span>
      <div style={{
        flex: 1,
        height: 1,
        background: `${color}33`,
        minWidth: 40,
      }} />
      {entry.status === 'complete' && (
        <span style={{ color: '#22c55e', fontSize: 11 }}>✓</span>
      )}
      {entry.status === 'failed' && (
        <span style={{ color: '#ef4444', fontSize: 11 }}>✗</span>
      )}
    </div>
  );
}
