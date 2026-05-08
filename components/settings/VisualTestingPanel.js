'use client';

import { useEffect, useState } from 'react';

export function VisualTestingPanel({ config, onChange }) {
  const vt = config?.visual_testing || {};
  const visionProfile = config?.models?.profiles?.[vt.vision_model || 'vision'] || {};
  const [draft, setDraft] = useState({
    enabled: !!vt.enabled,
    vision_model: vt.vision_model || 'vision',
    local_path: visionProfile.local_path || '',
    endpoint: visionProfile.endpoint || 'http://localhost:8081/v1',
    target_url: vt.target?.url || 'http://localhost:3000',
    max_fix_cycles: vt.max_fix_cycles ?? 2,
    auth_type: vt.auth?.type || 'none',
    pages: JSON.stringify(vt.pages || [], null, 2),
    checks: (vt.checks || []).join('\n'),
  });
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [pathOk, setPathOk] = useState(null);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState(null);

  // Verify the GGUF file actually exists on disk via /api/config (round-trip).
  useEffect(() => {
    let cancelled = false;
    if (!draft.local_path) { setPathOk(null); return; }
    fetch('/api/config?check_path=' + encodeURIComponent(draft.local_path))
      .then((r) => r.json())
      .then((d) => { if (!cancelled) setPathOk(!!d?.exists); })
      .catch(() => { if (!cancelled) setPathOk(null); });
    return () => { cancelled = true; };
  }, [draft.local_path]);

  const update = (key, value) => setDraft((d) => ({ ...d, [key]: value }));

  const save = async () => {
    setSaving(true);
    try {
      let parsedPages;
      try { parsedPages = JSON.parse(draft.pages); }
      catch { alert('pages JSON is invalid'); setSaving(false); return; }
      const updates = {
        visual_testing: {
          enabled: !!draft.enabled,
          vision_model: draft.vision_model,
          max_fix_cycles: Number(draft.max_fix_cycles) || 2,
          target: { ...(vt.target || {}), url: draft.target_url },
          auth: { ...(vt.auth || {}), type: draft.auth_type },
          pages: parsedPages,
          checks: draft.checks.split('\n').map((s) => s.trim()).filter(Boolean),
        },
        models: {
          profiles: {
            [draft.vision_model]: {
              ...visionProfile,
              local_path: draft.local_path,
              endpoint: draft.endpoint,
            },
          },
        },
      };
      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        setSavedAt(Date.now());
        if (onChange) onChange();
      }
    } finally {
      setSaving(false);
    }
  };

  const runNow = async () => {
    setRunning(true);
    setRunResult(null);
    try {
      const res = await fetch('/api/visual-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: 'manual-' + Date.now(), manual: true }),
      });
      // Stream is SSE; for the settings panel we just wait for it to finish.
      const reader = res.body?.getReader();
      const dec = new TextDecoder();
      let final = null;
      while (reader) {
        const { value, done } = await reader.read();
        if (done) break;
        const text = dec.decode(value);
        for (const line of text.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          const payload = line.slice(6);
          if (payload === '[DONE]') break;
          try {
            const event = JSON.parse(payload);
            if (event.type === 'visual_testing_done') final = event.result;
          } catch {
            // ignore non-JSON lines
          }
        }
      }
      setRunResult(final);
    } catch (err) {
      setRunResult({ error: err.message });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h2 style={{ margin: 0, fontSize: 14, color: '#e4e4e7' }}>Visual Testing</h2>
        <span style={{ color: '#71717a', fontSize: 11 }}>
          Playwright + local vision model. Three councils gate the flow.
        </span>
      </div>

      <label style={rowStyle}>
        <input type="checkbox" checked={draft.enabled} onChange={(e) => update('enabled', e.target.checked)} />
        <span style={{ color: '#e4e4e7', fontSize: 13 }}>Enabled (post-execute)</span>
        <span style={{ color: '#71717a', fontSize: 11 }}>When off, nothing runs.</span>
      </label>

      <Field
        label="Vision model GGUF path"
        hint={pathOk === false ? '⚠ File not found' : pathOk === true ? '✓ Exists' : 'Local path to a GGUF file (no auto-download).'}
        value={draft.local_path}
        onChange={(v) => update('local_path', v)}
        rightBadge={pathOk == null ? null : pathOk ? '✓' : '✗'}
        badgeColor={pathOk ? '#22c55e' : '#ef4444'}
      />

      <Field label="Vision endpoint" hint="Vision llama-server runs here. Default port 8081." value={draft.endpoint} onChange={(v) => update('endpoint', v)} />
      <Field label="Target URL" hint="Where Playwright connects to take screenshots." value={draft.target_url} onChange={(v) => update('target_url', v)} />

      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 12, color: '#a1a1aa' }}>Auth type</span>
        <select value={draft.auth_type} onChange={(e) => update('auth_type', e.target.value)} style={selectStyle}>
          <option value="none">none</option>
          <option value="basic">basic</option>
          <option value="bearer">bearer</option>
          <option value="cookie">cookie</option>
          <option value="custom">custom</option>
        </select>
        <span style={{ fontSize: 11, color: '#71717a' }}>
          Other auth fields (env-var names, login URL, custom script path) live in forge.config.yaml.
        </span>
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 12, color: '#a1a1aa' }}>Pages (JSON)</span>
        <textarea
          value={draft.pages}
          onChange={(e) => update('pages', e.target.value)}
          rows={6}
          style={{ ...inputStyle, fontFamily: 'monospace', minHeight: 120 }}
        />
        <span style={{ fontSize: 11, color: '#71717a' }}>
          Each entry: {`{ path, name, actions: [{ type, ... }] }`}
        </span>
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 12, color: '#a1a1aa' }}>Checks (one per line)</span>
        <textarea
          value={draft.checks}
          onChange={(e) => update('checks', e.target.value)}
          rows={5}
          style={inputStyle}
        />
      </label>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
        <button onClick={save} disabled={saving} style={primaryBtn}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button onClick={runNow} disabled={running || !draft.enabled} style={secondaryBtn}>
          {running ? 'Running visual test…' : 'Run Visual Test Now'}
        </button>
        {savedAt && <span style={{ color: '#22c55e', fontSize: 11 }}>Saved {new Date(savedAt).toLocaleTimeString()}</span>}
      </div>

      {runResult && (
        <pre style={{ marginTop: 8, padding: 12, background: '#0a0a0f', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 4, color: '#a1a1aa', fontSize: 11, maxHeight: 200, overflow: 'auto' }}>
{JSON.stringify(runResult, null, 2)}
        </pre>
      )}
    </div>
  );
}

function Field({ label, hint, value, onChange, rightBadge, badgeColor }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 12, color: '#a1a1aa', display: 'flex', justifyContent: 'space-between' }}>
        {label}
        {rightBadge && <span style={{ color: badgeColor || '#71717a' }}>{rightBadge}</span>}
      </span>
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)} style={inputStyle} />
      {hint && <span style={{ fontSize: 11, color: '#71717a' }}>{hint}</span>}
    </label>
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
const rowStyle = { display: 'flex', alignItems: 'center', gap: 8 };

const inputStyle = {
  background: '#0a0a0f',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: 4,
  padding: '6px 8px',
  color: '#e4e4e7',
  fontSize: 12,
};

const selectStyle = { ...inputStyle, fontSize: 12 };

const primaryBtn = {
  padding: '6px 12px',
  background: '#6366f1',
  color: 'white',
  border: 'none',
  borderRadius: 4,
  fontSize: 12,
  cursor: 'pointer',
};

const secondaryBtn = {
  padding: '6px 12px',
  background: 'rgba(255,255,255,0.06)',
  color: '#e4e4e7',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 4,
  fontSize: 12,
  cursor: 'pointer',
};
