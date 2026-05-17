'use client';

import { useStore } from '../../lib/store.js';
import { FindingCard } from '../../components/chat/FindingCard.js';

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
          {findings.map((f, i) => (
            <li key={f.id || i}>
              <FindingCard
                severity={f.severity}
                title={f.title}
                description={f.description}
                fix={f.fix}
                evidence={f.evidence}
                location={f.location}
                foundBy={f.foundBy}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
