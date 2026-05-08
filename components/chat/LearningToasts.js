'use client';

// Bottom-right toast stack for newly-learned rules. Each toast offers Keep
// or Dismiss; if neither is clicked, the auto-accept timer (server-side) saves
// the rule and the toast updates. Also surfaces the soft-cap context warning.
import { useStore } from '../../lib/store.js';

async function dismiss(rule) {
  try {
    await fetch('/api/rules', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rule, dismissPending: true }),
    });
  } catch {
    // Network error — still drop the toast locally so it doesn't linger.
  }
  useStore.getState().removePendingRule?.(rule);
}

export function LearningToasts() {
  const pendingRules = useStore((s) => s.pendingRules || []);
  const warning = useStore((s) => s.learningContextWarning);

  if (pendingRules.length === 0 && !warning) return null;

  return (
    <div style={containerStyle}>
      {warning && (
        <div style={{ ...toastStyle, borderColor: '#eab308' }}>
          <div style={{ color: '#eab308', fontWeight: 700, fontSize: 12, marginBottom: 4 }}>
            ⚠ Learned-rules context over soft cap
          </div>
          <div style={{ color: '#e4e4e7', fontSize: 12 }}>{warning.message}</div>
          <div style={{ marginTop: 6, display: 'flex', gap: 6 }}>
            <a
              href="/settings#learned-rules"
              style={btn('#eab308')}
              onClick={() => useStore.getState().setLearningContextWarning?.(null)}
            >
              Open cleanup
            </a>
            <button
              type="button"
              onClick={() => useStore.getState().setLearningContextWarning?.(null)}
              style={btn('rgba(255,255,255,0.06)', '#e4e4e7')}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {pendingRules.map((p) => (
        <div key={p.rule} style={toastStyle}>
          <div style={{ color: '#a5b4fc', fontWeight: 700, fontSize: 12, marginBottom: 4 }}>
            📌 {labelForStatus(p.status)}
          </div>
          <div style={{ color: '#e4e4e7', fontSize: 13 }}>"{p.rule}"</div>
          {p.status === 'pending' && (
            <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={() => useStore.getState().resolvePendingRule?.(p.rule, 'kept-by-user')}
                style={btn('#22c55e')}
              >
                Keep
              </button>
              <button
                type="button"
                onClick={() => dismiss(p.rule)}
                style={btn('rgba(255,255,255,0.06)', '#e4e4e7')}
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function labelForStatus(status) {
  if (status === 'pending') return 'Learned (auto-accept in 10s)';
  if (status === 'accepted') return 'Saved to .forge/context.md';
  if (status === 'kept-by-user') return 'Kept';
  if (status === 'duplicate') return 'Duplicate — skipped';
  if (typeof status === 'string' && status.startsWith('skipped:')) return `Skipped: ${status.slice(8)}`;
  return status || 'Learned';
}

const containerStyle = {
  position: 'fixed',
  bottom: 16,
  right: 16,
  zIndex: 1000,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  maxWidth: 360,
};

const toastStyle = {
  background: '#141420',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: 8,
  padding: 12,
  boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
};

function btn(bg, color = 'white') {
  return {
    padding: '4px 10px',
    background: bg,
    color,
    border: 'none',
    borderRadius: 4,
    fontSize: 11,
    cursor: 'pointer',
    textDecoration: 'none',
  };
}
