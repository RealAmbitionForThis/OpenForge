'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function OnboardingPage() {
  const router = useRouter();
  const [endpoint, setEndpoint] = useState('http://localhost:8080/v1');
  const [model, setModel] = useState('gemma-4-26b-a4b-opus-v2');
  const [project, setProject] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch('/api/project')
      .then((r) => r.json())
      .then(setProject)
      .catch(() => {});
  }, []);

  async function initialize() {
    setBusy(true);
    setError(null);
    try {
      try {
        const healthUrl = endpoint.replace(/\/v1\/?$/, '') + '/health';
        const healthRes = await fetch(healthUrl, { signal: AbortSignal.timeout(5000) });
        if (!healthRes.ok) throw new Error(`HTTP ${healthRes.status}`);
      } catch (err) {
        setError(`Cannot reach llama-server at ${endpoint}. Is it running? (${err.message})`);
        setBusy(false);
        return;
      }

      const res = await fetch('/api/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint, model }),
      });
      if (!res.ok) {
        const t = await res.json().catch(() => ({}));
        throw new Error(t.error || `init failed (${res.status})`);
      }
      router.push('/chat');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <div style={{ maxWidth: 540, width: '100%', display: 'flex', flexDirection: 'column', gap: 20, background: '#141420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: 24 }}>
        <div>
          <h1 style={{ margin: 0, color: '#e4e4e7', fontSize: 22 }}>Welcome to OpenForge</h1>
          <p style={{ marginTop: 6, color: '#71717a', fontSize: 13 }}>One-time setup. We'll write a `forge.config.yaml` to your project root.</p>
        </div>

        {project && (
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 6, padding: 12, color: '#a1a1aa', fontSize: 12, fontFamily: 'monospace' }}>
            <div>root: {project.root}</div>
            {project.language && <div>language: {project.language}</div>}
            {project.framework && <div>framework: {project.framework}</div>}
            {project.testFramework && <div>tests: {project.testFramework}</div>}
          </div>
        )}

        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ color: '#a1a1aa', fontSize: 12 }}>LLM endpoint (llama-server)</span>
          <input
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            style={{ padding: '8px 10px', background: '#0a0a0f', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6, color: '#e4e4e7', fontSize: 13, fontFamily: 'monospace' }}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ color: '#a1a1aa', fontSize: 12 }}>Model name</span>
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            style={{ padding: '8px 10px', background: '#0a0a0f', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6, color: '#e4e4e7', fontSize: 13, fontFamily: 'monospace' }}
          />
        </label>

        {error && <div style={{ color: '#ef4444', fontSize: 12 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={initialize}
            disabled={busy}
            style={{ padding: '8px 16px', background: busy ? 'rgba(99,102,241,0.4)' : '#6366f1', color: 'white', border: 'none', borderRadius: 6, cursor: busy ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 500 }}
          >
            {busy ? 'Initializing...' : 'Initialize OpenForge'}
          </button>
        </div>

        <div style={{ color: '#71717a', fontSize: 11 }}>
          Test mode is active when <code style={{ background: 'rgba(255,255,255,0.05)', padding: '1px 4px', borderRadius: 3 }}>OPENFORGE_TEST_MODE=true</code>. Set it in <code>.env.local</code> to develop without llama-server.
        </div>
      </div>
    </div>
  );
}
