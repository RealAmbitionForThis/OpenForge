'use client';

import { useEffect, useState } from 'react';

// Click-to-edit project root + include-dir whitelist. Lives in the StatusBar
// so users can re-target without leaving the chat. Calls /api/project to
// persist the change; no dev-server restart needed.
export function ProjectRootPicker() {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState(null);
  const [rootInput, setRootInput] = useState('');
  const [dirsInput, setDirsInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function refresh() {
    try {
      const res = await fetch('/api/project');
      if (!res.ok) return;
      const data = await res.json();
      setInfo(data);
      setRootInput(data.root || '');
      setDirsInput((data.includeDirs || []).join(', '));
    } catch {}
  }

  useEffect(() => { refresh(); }, []);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const includeDirs = dirsInput.split(',').map((s) => s.trim()).filter(Boolean);
      const res = await fetch('/api/project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ root: rootInput.trim(), includeDirs }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'failed to save');
        return;
      }
      setInfo(data);
      setOpen(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const root = info?.root || '...';
  const dirs = info?.includeDirs || [];
  const display = root.length > 40 ? '...' + root.slice(-37) : root;

  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 4 }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={`Project root: ${root}\nWorking dirs: ${dirs.length ? dirs.join(', ') : '(all)'}`}
        style={{
          background: 'transparent', border: '1px solid rgba(255,255,255,0.08)',
          color: '#a1a1aa', font: 'inherit', cursor: 'pointer',
          padding: '1px 6px', borderRadius: 3, fontSize: 11, fontFamily: 'monospace',
        }}
      >
        📁 {display}{dirs.length > 0 ? ` · ${dirs.length} dir(s)` : ''}
      </button>
      {open && (
        <div style={{
          position: 'absolute', bottom: '100%', right: 0, marginBottom: 6,
          background: '#141420', border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: 6, padding: 12, minWidth: 420, zIndex: 50,
          boxShadow: '0 8px 24px rgba(0,0,0,0.4)', fontSize: 12,
        }}>
          <div style={{ color: '#e4e4e7', fontWeight: 600, marginBottom: 8 }}>Project root + working dirs</div>
          <label style={{ display: 'block', color: '#a1a1aa', marginBottom: 4 }}>Root (absolute path)</label>
          <input
            value={rootInput}
            onChange={(e) => setRootInput(e.target.value)}
            placeholder="D:\path\to\project"
            style={{
              width: '100%', padding: '6px 8px', background: '#0a0a0f',
              color: '#e4e4e7', border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 4, fontFamily: 'monospace', fontSize: 12, marginBottom: 10,
            }}
          />
          <label style={{ display: 'block', color: '#a1a1aa', marginBottom: 4 }}>
            Whitelisted dirs (comma-separated, relative to root). Leave empty for the whole root.
          </label>
          <input
            value={dirsInput}
            onChange={(e) => setDirsInput(e.target.value)}
            placeholder="src, app, lib"
            style={{
              width: '100%', padding: '6px 8px', background: '#0a0a0f',
              color: '#e4e4e7', border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 4, fontFamily: 'monospace', fontSize: 12, marginBottom: 10,
            }}
          />
          {error && <div style={{ color: '#ef4444', marginBottom: 8 }}>{error}</div>}
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <button
              type="button" onClick={() => setOpen(false)}
              style={{ background: 'transparent', color: '#a1a1aa', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 4, padding: '4px 10px', fontSize: 12, cursor: 'pointer' }}
            >Cancel</button>
            <button
              type="button" onClick={save} disabled={saving || !rootInput.trim()}
              style={{ background: saving ? 'rgba(99,102,241,0.4)' : '#6366f1', color: 'white', border: 'none', borderRadius: 4, padding: '4px 10px', fontSize: 12, cursor: saving ? 'wait' : 'pointer' }}
            >{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
