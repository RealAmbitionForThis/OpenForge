'use client';

import { useEffect, useState } from 'react';
import { useStore } from '../../lib/store.js';

export default function PlanPage() {
  const planSteps = useStore((s) => s.planSteps);
  const plan = useStore((s) => s.plan);
  const sessionId = useStore((s) => s.sessionId);
  const messages = useStore((s) => s.messages);

  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  useEffect(() => {
    if (planSteps.length === 0) {
      setPreview(null);
      return;
    }
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    setLoadingPreview(true);
    fetch('/api/classify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: lastUser.content || '', plan: { steps: planSteps }, sessionId }),
    })
      .then((r) => r.json())
      .then(setPreview)
      .catch(() => setPreview(null))
      .finally(() => setLoadingPreview(false));
  }, [planSteps.length, sessionId]);

  return (
    <div style={{ flex: 1, padding: 24, overflow: 'auto', color: '#e4e4e7' }}>
      <h1 style={{ marginTop: 0, fontSize: 18 }}>Plan</h1>
      {planSteps.length === 0 ? (
        <p style={{ color: '#71717a', fontSize: 13 }}>No plan yet. Send a message in chat to generate one.</p>
      ) : (
        <>
          {preview && (
            <div style={{ marginBottom: 16, padding: 12, background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 8 }}>
              <div style={{ fontSize: 12, color: '#a5b4fc', marginBottom: 4 }}>
                {loadingPreview ? 'Classifying task…' : 'Council preview'}
              </div>
              {preview.classification?.categories?.length > 0 && (
                <div style={{ fontSize: 12, color: '#a1a1aa' }}>
                  Categories detected:{' '}
                  {preview.classification.categories.map((c, i) => (
                    <span key={c.name}>
                      {i > 0 ? ', ' : ''}
                      <span style={{ color: '#e4e4e7', fontWeight: 600 }}>{c.name}</span>
                    </span>
                  ))}
                </div>
              )}
              {preview.composition?.agents?.length > 0 && (
                <div style={{ fontSize: 12, color: '#a1a1aa', marginTop: 4 }}>
                  Would seat ({preview.composition.agents.length}): <code style={{ color: '#e4e4e7' }}>{preview.composition.agents.join(', ')}</code>
                </div>
              )}
              {preview.composition?.reason && (
                <div style={{ fontSize: 11, color: '#71717a', marginTop: 4 }}>{preview.composition.reason}</div>
              )}
              <button
                onClick={() => {
                  fetch('/api/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ message: '/council', sessionId, mode: 'council' }),
                  });
                }}
                style={{ marginTop: 8, padding: '4px 10px', background: '#6366f1', color: 'white', border: 'none', borderRadius: 4, fontSize: 11, cursor: 'pointer' }}
              >
                Launch Council
              </button>
            </div>
          )}

          <ol style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 0, listStyle: 'none' }}>
            {planSteps.map((s) => (
              <li key={s.id} style={{ background: '#141420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6, padding: 12 }}>
                <div style={{ fontSize: 14 }}>{s.description}</div>
                {s.files?.length > 0 && (
                  <div style={{ marginTop: 6, color: '#71717a', fontSize: 12, fontFamily: 'monospace' }}>{s.files.join(', ')}</div>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
