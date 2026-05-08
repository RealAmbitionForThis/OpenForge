'use client';

import { useStore } from '../../lib/store.js';

const SEVERITY_COLOR = {
  critical: '#ef4444',
  important: '#f97316',
  minor: '#3b82f6',
  nit: '#71717a',
};

export default function ReviewPage() {
  const findings = useStore((s) => s.findings);
  const healthScore = useStore((s) => s.healthScore);

  return (
    <div style={{ flex: 1, padding: 24, overflow: 'auto', color: '#e4e4e7' }}>
      <h1 style={{ marginTop: 0, fontSize: 18 }}>Review</h1>
      {healthScore != null && (
        <div style={{ marginBottom: 16, padding: 12, background: '#141420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8 }}>
          Health score: <strong>{healthScore}/100</strong>
        </div>
      )}
      {findings.length === 0 ? (
        <p style={{ color: '#71717a', fontSize: 13 }}>No findings yet. Run a review from chat.</p>
      ) : (
        <ul style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 0, listStyle: 'none' }}>
          {findings.map((f) => (
            <li key={f.id} style={{ background: '#141420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span style={{ background: SEVERITY_COLOR[f.severity] || '#71717a', color: '#0a0a0f', padding: '2px 8px', borderRadius: 4, fontSize: 10, fontWeight: 700, textTransform: 'uppercase' }}>{f.severity}</span>
                <span style={{ color: '#e4e4e7', fontSize: 14 }}>{f.title}</span>
                <span style={{ marginLeft: 'auto', color: '#71717a', fontSize: 11, fontFamily: 'monospace' }}>{f.location}</span>
              </div>
              {f.description && <div style={{ color: '#a1a1aa', fontSize: 13 }}>{f.description}</div>}
              {f.evidence && (
                <pre style={{ marginTop: 8, padding: 10, background: 'rgba(255,255,255,0.03)', borderRadius: 4, color: '#e4e4e7', fontSize: 12, overflow: 'auto' }}>{f.evidence}</pre>
              )}
              {f.fix && <div style={{ marginTop: 8, color: '#a1a1aa', fontSize: 12 }}><strong style={{ color: '#22c55e' }}>fix: </strong>{f.fix}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
