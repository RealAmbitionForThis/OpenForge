'use client';

import { useState } from 'react';

const KV_GB_AT_32K = 0.6;

function kvCacheGb(contextSize) {
  return +(KV_GB_AT_32K * (contextSize / 32768)).toFixed(2);
}

function freeGb(totalGb, modelGb, contextSize) {
  return +(totalGb - modelGb - kvCacheGb(contextSize)).toFixed(2);
}

function activeProfileFromConfig(config) {
  const active = config?.models?.active;
  const profile = active && config?.models?.profiles?.[active];
  return profile || null;
}

export function ServerSetupPanel({ config }) {
  const [copyTick, setCopyTick] = useState(null);
  const profile = activeProfileFromConfig(config);
  const contextSize = profile?.context_size ?? 65536;
  const maxTokens = profile?.max_tokens ?? 32768;
  const modelGb = profile?.vram_estimate_gb ?? 19;
  const contextBudget = config?.agents?.context_budget ?? 32000;
  const totalGb = 32;
  const kv = kvCacheGb(contextSize);
  const free = freeGb(totalGb, modelGb, contextSize);
  const overBudget = contextBudget >= contextSize;
  const serverCmd = profile?.server_command || null;

  return (
    <div style={{ background: '#141420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 14, color: '#e4e4e7' }}>Server Setup (llama-server)</h2>
        <span style={{ color: '#71717a', fontSize: 11 }}>{profile?.display_name || 'active model'}</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontSize: 12, color: '#a1a1aa' }}>
        <span>Model weights:</span><span style={{ color: '#e4e4e7' }}>~{modelGb} GB</span>
        <span>KV cache @ {contextSize.toLocaleString()} ctx:</span><span style={{ color: '#e4e4e7' }}>~{kv} GB</span>
        <span>Free VRAM (estimated, 32 GB card):</span><span style={{ color: free > 4 ? '#22c55e' : '#eab308' }}>~{free} GB</span>
        <span>Output reserve (max_tokens):</span><span style={{ color: '#e4e4e7' }}>{maxTokens.toLocaleString()} tokens</span>
        <span>Context budget per agent:</span><span style={{ color: overBudget ? '#ef4444' : '#e4e4e7' }}>{contextBudget.toLocaleString()} tokens</span>
      </div>

      {overBudget && (
        <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 6, padding: 8, color: '#fca5a5', fontSize: 12 }}>
          context_budget ({contextBudget}) is greater than or equal to context_size ({contextSize}). Lower context_budget OR raise context_size and restart llama-server.
        </div>
      )}

      <div style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 6, padding: 8, color: '#a5b4fc', fontSize: 11 }}>
        Note: <code style={{ background: 'rgba(255,255,255,0.05)', padding: '0 4px', borderRadius: 3 }}>-c</code> pre-allocates KV cache at server startup. Larger values use more VRAM but allow longer conversations. <code style={{ background: 'rgba(255,255,255,0.05)', padding: '0 4px', borderRadius: 3 }}>--no-context-shift</code> means OpenForge will see an explicit error when context fills up (good — surfaces the problem instead of silently dropping tokens).
      </div>

      {serverCmd && (
        <div>
          <div style={{ color: '#a1a1aa', fontSize: 12, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
            llama-server command:
            <button
              onClick={() => {
                navigator.clipboard?.writeText(serverCmd);
                setCopyTick(Date.now());
                setTimeout(() => setCopyTick(null), 1500);
              }}
              style={{ padding: '2px 8px', background: 'rgba(99,102,241,0.15)', border: '1px solid #6366f1', color: '#a5b4fc', borderRadius: 3, fontSize: 10, cursor: 'pointer' }}
            >
              {copyTick ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <pre style={{ background: '#0a0a0f', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 6, padding: 12, fontSize: 11, fontFamily: 'monospace', color: '#e4e4e7', overflow: 'auto', whiteSpace: 'pre-wrap', margin: 0 }}>
            {serverCmd}
          </pre>
        </div>
      )}

      {!serverCmd && (
        <div style={{ color: '#71717a', fontSize: 12 }}>No server command configured for this profile.</div>
      )}

      <div style={{ color: '#71717a', fontSize: 11 }}>
        <code>--parallel 1</code> ensures only one KV cache slot is allocated. OpenForge runs agents sequentially, so additional slots only waste VRAM.
      </div>
    </div>
  );
}
