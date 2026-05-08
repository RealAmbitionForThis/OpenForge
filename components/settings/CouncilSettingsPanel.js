'use client';

import { useState } from 'react';

export function CouncilSettingsPanel({ config, onChange }) {
  const cc = config?.council || {};
  const [draft, setDraft] = useState({
    dynamic: cc.dynamic !== false,
    always_include: (cc.always_include || ['error-handling', 'edge-case']).join(', '),
    override_include: (cc.override_include || []).join(', '),
    override_exclude: (cc.override_exclude || []).join(', '),
    min_specialists: cc.min_specialists ?? 2,
    max_specialists: cc.max_specialists ?? 8,
  });
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);

  const update = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  const parseList = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

  const save = async () => {
    setSaving(true);
    try {
      const updates = {
        council: {
          dynamic: draft.dynamic,
          always_include: parseList(draft.always_include),
          override_include: parseList(draft.override_include),
          override_exclude: parseList(draft.override_exclude),
          min_specialists: Number(draft.min_specialists) || 2,
          max_specialists: Number(draft.max_specialists) || 8,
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

  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h2 style={{ margin: 0, fontSize: 14, color: '#e4e4e7' }}>Council Composition</h2>
        <span style={{ color: '#71717a', fontSize: 11 }}>
          {draft.dynamic ? 'Dynamic — task classifier picks specialists' : 'Static — uses default_agents only'}
        </span>
      </div>

      <label style={rowStyle}>
        <input type="checkbox" checked={draft.dynamic} onChange={(e) => update('dynamic', e.target.checked)} />
        <span style={{ color: '#e4e4e7', fontSize: 13 }}>Dynamic composition (default on)</span>
        <span style={{ color: '#71717a', fontSize: 11 }}>
          When on, the LLM classifies your task and the council seats relevant specialists.
        </span>
      </label>

      <Field
        label="Always include"
        hint="Agents seated regardless of classification (comma-separated)."
        value={draft.always_include}
        onChange={(v) => update('always_include', v)}
        disabled={!draft.dynamic}
      />

      <Field
        label="Override include"
        hint="Force-add these agents to every council, even if classification missed them."
        value={draft.override_include}
        onChange={(v) => update('override_include', v)}
      />

      <Field
        label="Override exclude"
        hint="Never seat these agents, even if classification picks them."
        value={draft.override_exclude}
        onChange={(v) => update('override_exclude', v)}
      />

      <div style={{ display: 'flex', gap: 12 }}>
        <NumberField
          label="Min specialists"
          value={draft.min_specialists}
          onChange={(v) => update('min_specialists', v)}
        />
        <NumberField
          label="Max specialists"
          value={draft.max_specialists}
          onChange={(v) => update('max_specialists', v)}
        />
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
        <button
          onClick={save}
          disabled={saving}
          style={{
            padding: '6px 12px',
            background: '#6366f1',
            color: 'white',
            border: 'none',
            borderRadius: 4,
            fontSize: 12,
            cursor: saving ? 'wait' : 'pointer',
          }}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        {savedAt && <span style={{ color: '#22c55e', fontSize: 11 }}>Saved {new Date(savedAt).toLocaleTimeString()}</span>}
      </div>
    </div>
  );
}

function Field({ label, hint, value, onChange, disabled }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 12, color: '#a1a1aa' }}>{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        style={{
          background: '#0a0a0f',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 4,
          padding: '6px 8px',
          color: '#e4e4e7',
          fontSize: 12,
          fontFamily: 'monospace',
          opacity: disabled ? 0.5 : 1,
        }}
      />
      {hint && <span style={{ fontSize: 11, color: '#71717a' }}>{hint}</span>}
    </label>
  );
}

function NumberField({ label, value, onChange }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
      <span style={{ fontSize: 12, color: '#a1a1aa' }}>{label}</span>
      <input
        type="number"
        min={0}
        max={50}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          background: '#0a0a0f',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 4,
          padding: '6px 8px',
          color: '#e4e4e7',
          fontSize: 12,
          width: 80,
        }}
      />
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

const headerStyle = {
  display: 'flex',
  alignItems: 'baseline',
  gap: 12,
};

const rowStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};
