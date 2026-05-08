'use client';

import { useEffect, useState } from 'react';
import { ServerSetupPanel } from '../../components/settings/ServerSetupPanel.js';
import { CouncilSettingsPanel } from '../../components/settings/CouncilSettingsPanel.js';
import { ModelProfilesPanel } from '../../components/settings/ModelProfilesPanel.js';
import { VisualTestingPanel } from '../../components/settings/VisualTestingPanel.js';
import { LearnedRulesPanel } from '../../components/settings/LearnedRulesPanel.js';

export default function SettingsPage() {
  const [config, setConfig] = useState(null);
  const [agents, setAgents] = useState(null);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    fetch('/api/config').then((r) => r.json()).then(setConfig).catch(() => {});
    fetch('/api/agents').then((r) => r.json()).then(setAgents).catch(() => {});
    fetch('/api/health').then((r) => r.json()).then(setHealth).catch(() => {});
  }, []);

  return (
    <div style={{ flex: 1, padding: 24, overflow: 'auto', color: '#e4e4e7', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: 18 }}>Settings</h1>

      {health && (
        <div style={{ background: '#141420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: 12, fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 8, height: 8, borderRadius: 999, background: health.ok ? '#22c55e' : '#ef4444' }} />
          LLM endpoint: <code style={{ color: '#a5b4fc' }}>{config?.llm?.endpoint || 'unknown'}</code>
          {health.testMode && <span style={{ background: '#eab308', color: '#0a0a0f', padding: '1px 6px', borderRadius: 3, fontSize: 10, fontWeight: 700 }}>TEST MODE</span>}
          <span style={{ color: '#71717a', marginLeft: 'auto' }}>model: {health.model || 'n/a'}</span>
        </div>
      )}

      {config && <ModelProfilesPanel config={config} onChange={() => fetch('/api/config').then((r) => r.json()).then(setConfig)} />}

      {config && <ServerSetupPanel config={config} />}

      {config && <CouncilSettingsPanel config={config} onChange={() => fetch('/api/config').then((r) => r.json()).then(setConfig)} />}

      {config && <VisualTestingPanel config={config} onChange={() => fetch('/api/config').then((r) => r.json()).then(setConfig)} />}

      <LearnedRulesPanel />

      {agents && (
        <div style={{ background: '#141420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: 12 }}>
          <div style={{ fontSize: 13, color: '#e4e4e7', marginBottom: 6 }}>Agent templates loaded</div>
          <div style={{ color: '#a1a1aa', fontSize: 12, fontFamily: 'monospace' }}>{agents.count} templates</div>
          <details style={{ marginTop: 6 }}>
            <summary style={{ cursor: 'pointer', color: '#71717a', fontSize: 11 }}>Show all</summary>
            <div style={{ marginTop: 6, color: '#a1a1aa', fontSize: 11, fontFamily: 'monospace', lineHeight: 1.6 }}>{(agents.templates || []).join(', ')}</div>
          </details>
        </div>
      )}

      {config && (
        <details>
          <summary style={{ cursor: 'pointer', color: '#71717a', fontSize: 12 }}>Raw config</summary>
          <pre style={{ marginTop: 8, padding: 16, background: '#141420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, color: '#a1a1aa', fontSize: 11, overflow: 'auto' }}>
            {JSON.stringify(config, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
