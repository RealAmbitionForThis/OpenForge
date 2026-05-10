'use client';

import { useState } from 'react';

export function ModelProfilesPanel({ config, onChange }) {
  const profiles = config?.models?.profiles || {};
  const active = config?.models?.active;
  const [busy, setBusy] = useState(null);
  const [copyTick, setCopyTick] = useState(null);

  const setActive = async (name) => {
    setBusy(name);
    try {
      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ models: { active: name } }),
      });
      if (res.ok && onChange) onChange();
    } finally {
      setBusy(null);
    }
  };

  const profileNames = Object.keys(profiles);
  const activeProfile = active && profiles[active] ? profiles[active] : null;

  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h2 style={{ margin: 0, fontSize: 14, color: '#e4e4e7' }}>Model Profiles</h2>
        <span style={{ color: '#71717a', fontSize: 11 }}>
          One model loaded at a time. Switching means restarting llama-server with a different GGUF.
        </span>
      </div>

      {profileNames.length === 0 && (
        <div style={{ color: '#71717a', fontSize: 12 }}>No profiles configured. Add one to forge.config.yaml.</div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
        {profileNames.map((name) => {
          const p = profiles[name];
          const isActive = name === active;
          return (
            <div
              key={name}
              style={{
                background: '#0a0a0f',
                border: '1px solid ' + (isActive ? '#22c55e' : 'rgba(255,255,255,0.08)'),
                borderRadius: 6,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ color: '#e4e4e7', fontSize: 13, fontWeight: 600 }}>{p.display_name || name}</div>
                  <div style={{ color: '#71717a', fontSize: 10, fontFamily: 'monospace' }}>{name}</div>
                </div>
                {isActive && <span style={{ color: '#22c55e', fontSize: 10, fontWeight: 700 }}>ACTIVE</span>}
              </div>
              <div style={{ color: '#a1a1aa', fontSize: 11, fontFamily: 'monospace', wordBreak: 'break-all' }}>{p.gguf}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 8px', fontSize: 11, color: '#a1a1aa' }}>
                <span>Context:</span>
                <span style={{ color: '#e4e4e7' }}>{(p.context_size || 0).toLocaleString()}</span>
                <span>Max tokens:</span>
                <span style={{ color: '#e4e4e7' }}>{(p.max_tokens || 0).toLocaleString()}</span>
                {p.vram_estimate_gb != null && (
                  <>
                    <span>VRAM est:</span>
                    <span style={{ color: '#e4e4e7' }}>~{p.vram_estimate_gb} GB</span>
                  </>
                )}
              </div>
              <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                <Badge ok={p.thinking?.supported}>thinking</Badge>
                <Badge ok={p.tools?.supported}>tools</Badge>
                <Badge ok={p.thinking?.soft_switch}>soft-switch</Badge>
              </div>
              {!isActive && (
                <button
                  onClick={() => setActive(name)}
                  disabled={busy === name}
                  style={{
                    marginTop: 4,
                    padding: '4px 10px',
                    background: 'rgba(99,102,241,0.15)',
                    border: '1px solid #6366f1',
                    color: '#a5b4fc',
                    borderRadius: 4,
                    fontSize: 11,
                    cursor: busy === name ? 'wait' : 'pointer',
                  }}
                >
                  {busy === name ? 'Setting…' : 'Set Active'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {activeProfile?.server_command && (
        <div style={{ marginTop: 8 }}>
          <div style={{ color: '#a1a1aa', fontSize: 12, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
            llama-server command for active profile:
            {activeProfile.draft_model_path && activeProfile.server_command_with_drafter && (
              <span style={{ background: 'rgba(234,179,8,0.15)', border: '1px solid rgba(234,179,8,0.4)', color: '#fbbf24', padding: '1px 6px', borderRadius: 3, fontSize: 10, fontWeight: 600 }}>MTP Enabled</span>
            )}
            <button
              onClick={() => {
                const cmd = (activeProfile.draft_model_path && activeProfile.server_command_with_drafter)
                  ? activeProfile.server_command_with_drafter
                  : activeProfile.server_command;
                navigator.clipboard?.writeText(cmd);
                setCopyTick(Date.now());
                setTimeout(() => setCopyTick(null), 1500);
              }}
              style={{
                padding: '2px 8px',
                background: 'rgba(99,102,241,0.15)',
                border: '1px solid #6366f1',
                color: '#a5b4fc',
                borderRadius: 3,
                fontSize: 10,
                cursor: 'pointer',
              }}
            >
              {copyTick ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <pre
            style={{
              background: '#0a0a0f',
              border: '1px solid rgba(255,255,255,0.06)',
              borderRadius: 6,
              padding: 12,
              fontSize: 11,
              fontFamily: 'monospace',
              color: '#e4e4e7',
              overflow: 'auto',
              whiteSpace: 'pre-wrap',
              margin: 0,
            }}
          >
            {(activeProfile.draft_model_path && activeProfile.server_command_with_drafter)
              ? activeProfile.server_command_with_drafter
              : activeProfile.server_command}
          </pre>
          {activeProfile.draft_model_path && !activeProfile.server_command_with_drafter && (
            <div style={{ color: '#71717a', fontSize: 11, marginTop: 4 }}>
              Download MTP drafter for ~2x speed boost.
            </div>
          )}
          {!activeProfile.draft_model_path && activeProfile.server_command_with_drafter && (
            <div style={{ color: '#71717a', fontSize: 11, marginTop: 4 }}>
              Set <code style={{ background: 'rgba(255,255,255,0.05)', padding: '0 4px', borderRadius: 3 }}>draft_model_path</code> in your profile to enable MTP drafting (~2x speed).
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Badge({ ok, children }) {
  return (
    <span
      style={{
        background: ok ? 'rgba(34,197,94,0.1)' : 'rgba(113,113,122,0.1)',
        border: '1px solid ' + (ok ? 'rgba(34,197,94,0.3)' : 'rgba(113,113,122,0.3)'),
        color: ok ? '#22c55e' : '#71717a',
        padding: '1px 6px',
        borderRadius: 3,
        fontSize: 10,
        fontWeight: 600,
      }}
    >
      {ok ? '✓ ' : '× '}
      {children}
    </span>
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
