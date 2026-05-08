'use client';

import { useState } from 'react';

const MODEL_WEIGHTS_GB = 21;
const KV_GB_AT_32K = 0.6;

function kvCacheGb(contextSize) {
  return +(KV_GB_AT_32K * (contextSize / 32768)).toFixed(2);
}

function freeGb(totalGb, contextSize) {
  return +(totalGb - MODEL_WEIGHTS_GB - kvCacheGb(contextSize)).toFixed(2);
}

function activeProfileFromConfig(config) {
  const active = config?.models?.active;
  const profile = active && config?.models?.profiles?.[active];
  return profile || null;
}

const PS_COMMAND = (contextSize, maxTokens) => `./llama-server \`
  -hf unsloth/Qwen3.6-35B-A3B-GGUF:UD-Q4_K_XL \`
  -ngl 99 -fa --parallel 1 \`
  --temp 0.6 --top-p 0.95 --top-k 20 --min-p 0.00 \`
  --presence-penalty 1.5 \`
  -c ${contextSize} -n ${maxTokens} \`
  --no-context-shift \`
  --chat-template-kwargs "{\\"enable_thinking\\":true}" \`
  --host 127.0.0.1 --port 8080`;

const SH_COMMAND = (contextSize, maxTokens) => `./llama-server \\
  -hf unsloth/Qwen3.6-35B-A3B-GGUF:UD-Q4_K_XL \\
  -ngl 99 -fa --parallel 1 \\
  --temp 0.6 --top-p 0.95 --top-k 20 --min-p 0.00 \\
  --presence-penalty 1.5 \\
  -c ${contextSize} -n ${maxTokens} \\
  --no-context-shift \\
  --chat-template-kwargs '{"enable_thinking":true}' \\
  --host 127.0.0.1 --port 8080`;

export function ServerSetupPanel({ config }) {
  const [shell, setShell] = useState('powershell');
  const profile = activeProfileFromConfig(config);
  const contextSize = profile?.context_size ?? 65536;
  const maxTokens = profile?.max_tokens ?? 32768;
  const contextBudget = config?.agents?.context_budget ?? 32000;
  const totalGb = 32;
  const kv = kvCacheGb(contextSize);
  const free = freeGb(totalGb, contextSize);
  const overBudget = contextBudget >= contextSize;

  return (
    <div style={{ background: '#141420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 14, color: '#e4e4e7' }}>Server Setup (llama-server)</h2>
        <span style={{ color: '#71717a', fontSize: 11 }}>RTX 5090 / 32 GB VRAM, {profile?.display_name || 'active model'}</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontSize: 12, color: '#a1a1aa' }}>
        <span>Model weights:</span><span style={{ color: '#e4e4e7' }}>~{MODEL_WEIGHTS_GB} GB</span>
        <span>KV cache @ {contextSize.toLocaleString()} ctx:</span><span style={{ color: '#e4e4e7' }}>~{kv} GB</span>
        <span>Free VRAM (estimated):</span><span style={{ color: free > 4 ? '#22c55e' : '#eab308' }}>~{free} GB</span>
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

      <div>
        <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
          {['powershell', 'bash'].map((s) => (
            <button
              key={s}
              onClick={() => setShell(s)}
              style={{ padding: '4px 10px', fontSize: 11, background: shell === s ? 'rgba(99,102,241,0.2)' : 'transparent', border: '1px solid ' + (shell === s ? '#6366f1' : 'rgba(255,255,255,0.1)'), borderRadius: 4, color: '#e4e4e7', cursor: 'pointer' }}
            >
              {s === 'powershell' ? 'PowerShell (Windows)' : 'Bash (macOS / Linux / Git Bash)'}
            </button>
          ))}
        </div>
        <pre style={{ background: '#0a0a0f', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 6, padding: 12, fontSize: 11, fontFamily: 'monospace', color: '#e4e4e7', overflow: 'auto', whiteSpace: 'pre' }}>
          {shell === 'powershell' ? PS_COMMAND(contextSize, maxTokens) : SH_COMMAND(contextSize, maxTokens)}
        </pre>
      </div>

      <div style={{ color: '#71717a', fontSize: 11 }}>
        <code>--parallel 1</code> ensures only one KV cache slot is allocated. OpenForge runs agents sequentially, so additional slots only waste VRAM.
      </div>
    </div>
  );
}
