'use client';

export default function ErrorPage({ error, reset }) {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32, color: '#ef4444' }}>
      <h1 style={{ fontSize: 22, margin: 0 }}>Server error</h1>
      <pre style={{ color: '#71717a', fontSize: 12, whiteSpace: 'pre-wrap', maxWidth: 700 }}>{error?.message || String(error)}</pre>
      <button onClick={reset} style={{ padding: '8px 16px', background: '#6366f1', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer' }}>Try again</button>
    </div>
  );
}
