'use client';

import { useState, useEffect, useCallback } from 'react';

export function ModelSelector() {
  const [profiles, setProfiles] = useState({});
  const [activeProfile, setActiveProfile] = useState('');
  const [serverModels, setServerModels] = useState([]);
  const [currentGguf, setCurrentGguf] = useState('');
  const [contextSize, setContextSize] = useState(0);
  const [maxTokens, setMaxTokens] = useState(0);
  const [serverError, setServerError] = useState(null);
  const [switching, setSwitching] = useState(false);

  function loadProfileValues(profileKey, allProfiles) {
    const p = allProfiles[profileKey];
    if (!p) return;
    setCurrentGguf(p.gguf || '');
    setContextSize(p.context_size || 65536);
    setMaxTokens(p.max_tokens || 8192);
  }

  useEffect(() => {
    fetch('/api/config')
      .then(r => r.json())
      .then(cfg => {
        const p = cfg.models?.profiles || {};
        const a = cfg.models?.active || '';
        setProfiles(p);
        setActiveProfile(a);
        loadProfileValues(a, p);
      })
      .catch(() => {});

    fetch('/api/models')
      .then(r => r.json())
      .then(data => {
        setServerModels(data.models || []);
        if (data.error) setServerError(data.error);
      })
      .catch(err => setServerError(err.message));
  }, []);

  const saveProfileField = useCallback(async (field, value) => {
    if (!activeProfile) return;
    setSwitching(true);
    try {
      await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ models: { profiles: { [activeProfile]: { [field]: value } } } }),
      });
      setProfiles(prev => ({
        ...prev,
        [activeProfile]: { ...prev[activeProfile], [field]: value },
      }));
    } catch {}
    setSwitching(false);
  }, [activeProfile]);

  async function handleProfileSwitch(e) {
    const next = e.target.value;
    setActiveProfile(next);
    setSwitching(true);
    try {
      await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ models: { active: next } }),
      });
      loadProfileValues(next, profiles);
    } catch {}
    setSwitching(false);
  }

  async function handleModelSwitch(e) {
    const newGguf = e.target.value;
    setCurrentGguf(newGguf);
    await saveProfileField('gguf', newGguf);
  }

  function handleContextSize(e) {
    const v = parseInt(e.target.value) || 0;
    setContextSize(v);
  }

  function handleMaxTokens(e) {
    const v = parseInt(e.target.value) || 0;
    setMaxTokens(v);
  }

  const profileKeys = Object.keys(profiles);
  if (profileKeys.length === 0) return null;

  const ggufInList = serverModels.includes(currentGguf);
  const mismatch = serverModels.length > 0 && currentGguf && !ggufInList;
  const tokenWarning = contextSize > 0 && maxTokens >= contextSize;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '5px 16px',
      borderBottom: '1px solid rgba(255,255,255,0.06)',
      background: '#0f0f13',
      fontSize: 11,
      flexWrap: 'wrap',
    }}>
      <Label>profile</Label>
      <select
        value={activeProfile}
        onChange={handleProfileSwitch}
        disabled={switching}
        style={selectStyle}
      >
        {profileKeys.map(k => (
          <option key={k} value={k}>{profiles[k].display_name || k}</option>
        ))}
      </select>

      <Sep />

      <Label>model</Label>
      {serverModels.length > 0 ? (
        <select
          value={currentGguf}
          onChange={handleModelSwitch}
          disabled={switching}
          style={{
            ...selectStyle,
            borderColor: mismatch ? '#ef4444' : 'rgba(255,255,255,0.12)',
          }}
        >
          {!ggufInList && currentGguf && (
            <option value={currentGguf}>{currentGguf} (not on server)</option>
          )}
          {serverModels.map(m => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      ) : (
        <input
          type="text"
          value={currentGguf}
          onChange={e => setCurrentGguf(e.target.value)}
          onBlur={() => saveProfileField('gguf', currentGguf)}
          onKeyDown={e => { if (e.key === 'Enter') saveProfileField('gguf', currentGguf); }}
          placeholder="model name..."
          style={{ ...inputStyle, width: 200 }}
        />
      )}

      <Sep />

      <Label>ctx</Label>
      <input
        type="number"
        value={contextSize}
        onChange={handleContextSize}
        onBlur={() => saveProfileField('context_size', contextSize)}
        onKeyDown={e => { if (e.key === 'Enter') saveProfileField('context_size', contextSize); }}
        step={1024}
        min={1024}
        style={{ ...inputStyle, width: 70 }}
        title="Context window size (total tokens for prompt + generation)"
      />

      <Label>max out</Label>
      <input
        type="number"
        value={maxTokens}
        onChange={handleMaxTokens}
        onBlur={() => saveProfileField('max_tokens', maxTokens)}
        onKeyDown={e => { if (e.key === 'Enter') saveProfileField('max_tokens', maxTokens); }}
        step={512}
        min={256}
        style={{
          ...inputStyle,
          width: 64,
          borderColor: tokenWarning ? '#ef4444' : 'rgba(255,255,255,0.12)',
        }}
        title="Max output tokens per response"
      />

      {tokenWarning && (
        <span style={{ color: '#ef4444', fontSize: 10, fontWeight: 600 }}>
          max_tokens ≥ context — no room for prompt!
        </span>
      )}
      {switching && <span style={{ color: '#6366f1', fontSize: 10 }}>saving...</span>}
      {mismatch && (
        <span style={{ color: '#ef4444', fontSize: 10, fontWeight: 600 }}>
          MISMATCH
        </span>
      )}
      {serverError && serverModels.length === 0 && (
        <span style={{ color: '#f59e0b', fontSize: 10 }}>server offline</span>
      )}
    </div>
  );
}

function Label({ children }) {
  return <span style={{ color: '#52525b', fontFamily: 'monospace', fontSize: 10, userSelect: 'none' }}>{children}</span>;
}

function Sep() {
  return <span style={{ color: '#27272a', fontSize: 10 }}>|</span>;
}

const selectStyle = {
  background: '#18181b',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 4,
  color: '#e4e4e7',
  fontSize: 11,
  fontFamily: 'monospace',
  padding: '2px 6px',
  cursor: 'pointer',
  outline: 'none',
};

const inputStyle = {
  background: '#18181b',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 4,
  color: '#e4e4e7',
  fontSize: 11,
  fontFamily: 'monospace',
  padding: '2px 6px',
  outline: 'none',
};
