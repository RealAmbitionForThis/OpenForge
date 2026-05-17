'use client';

import { useState } from 'react';
import { useStore } from '../../lib/store.js';
import { useChatSSE } from '../../hooks/useChatSSE.js';

const CODING_MODES = ['careful', 'fast', 'strict', 'paranoid', 'refactor', 'fix'];

export function InputBar() {
  const [value, setValue] = useState('');
  const { sendMessage, abort, queueSteer } = useChatSSE();
  const pipelineStatus = useStore((s) => s.pipelineStatus);
  const autoModeActive = useStore((s) => s.autoModeActive);
  const bypassApprovals = useStore((s) => s.bypassApprovals);
  const toggleBypassApprovals = useStore((s) => s.toggleBypassApprovals);
  const openSlashPalette = useStore((s) => s.openSlashPalette);
  const codingMode = useStore((s) => s.codingMode);
  const setCodingModeManual = useStore((s) => s.setCodingModeManual);
  // Drive from the server-synced pipelineStatus rather than streamingMessageId.
  // Event replay can leave streamingMessageId dangling after reload, which would
  // misroute Send through queueSteer and prevent starting a new run.
  const pipelineRunning = pipelineStatus === 'running';
  const disabled = autoModeActive;

  function onChange(e) {
    const next = e.target.value;
    // Typing "/" as the very first character pops the slash palette so the
    // user can browse all commands without remembering Ctrl+K.
    if (value === '' && next === '/') {
      openSlashPalette('');
      return;
    }
    setValue(next);
  }

  function submit(e) {
    e?.preventDefault?.();
    const text = value.trim();
    if (!text || disabled) return;
    setValue('');
    if (pipelineRunning) {
      queueSteer(text);
    } else {
      sendMessage(text);
    }
  }

  function onKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      submit(e);
    }
  }

  return (
    <form onSubmit={submit} style={{ borderTop: '1px solid rgba(255,255,255,0.08)', padding: 12, background: '#0a0a0f', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 11 }}>
        <button
          type="button"
          onClick={toggleBypassApprovals}
          title="When ON, the orchestrator runs hands-free: no approval prompts, council deadlocks auto-resolve, and QA runs after writes."
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '4px 10px',
            background: bypassApprovals ? 'rgba(234,179,8,0.18)' : 'rgba(255,255,255,0.04)',
            color: bypassApprovals ? '#facc15' : '#a1a1aa',
            border: '1px solid ' + (bypassApprovals ? 'rgba(234,179,8,0.5)' : 'rgba(255,255,255,0.08)'),
            borderRadius: 4,
            fontSize: 11,
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: bypassApprovals ? '#facc15' : '#52525b' }} />
          Bypass approvals {bypassApprovals ? 'ON' : 'OFF'}
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 4 }}>
          <span style={{ color: '#52525b', fontSize: 10 }}>style:</span>
          <select
            value={codingMode}
            onChange={(e) => setCodingModeManual(e.target.value)}
            disabled={disabled}
            style={{
              background: '#141420',
              color: '#a5b4fc',
              border: '1px solid rgba(99,102,241,0.3)',
              borderRadius: 4,
              fontSize: 11,
              padding: '3px 6px',
              cursor: disabled ? 'not-allowed' : 'pointer',
              fontFamily: 'monospace',
              outline: 'none',
            }}
          >
            {CODING_MODES.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
        {bypassApprovals && (
          <span style={{ color: '#71717a' }}>auto-mode for next message</span>
        )}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <textarea
        value={value}
        onChange={onChange}
        onKeyDown={onKey}
        rows={1}
        placeholder={disabled ? 'Auto-mode running...' : pipelineRunning ? 'Steer the agents... (Shift+Enter for newline)' : 'Ask OpenForge anything (Shift+Enter for newline)'}
        disabled={disabled}
        style={{
          flex: 1,
          padding: '10px 12px',
          background: '#141420',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 6,
          color: '#e4e4e7',
          fontSize: 14,
          fontFamily: 'inherit',
          resize: 'none',
          outline: 'none',
        }}
      />
      {(pipelineRunning || disabled) && (
        <button
          type="button"
          onClick={abort}
          style={{
            padding: '0 16px',
            background: 'rgba(239,68,68,0.18)',
            color: '#f87171',
            border: '1px solid rgba(239,68,68,0.5)',
            borderRadius: 6,
            fontSize: 13,
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          Stop
        </button>
      )}
      {!disabled && (
        <button
          type="submit"
          disabled={!value.trim()}
          style={{
            padding: '0 16px',
            background: !value.trim() ? 'rgba(255,255,255,0.04)' : pipelineRunning ? '#a855f7' : '#6366f1',
            color: !value.trim() ? '#71717a' : 'white',
            border: 'none',
            borderRadius: 6,
            fontSize: 13,
            fontWeight: 500,
            cursor: !value.trim() ? 'not-allowed' : 'pointer',
          }}
        >
          {pipelineRunning ? 'Queue' : 'Send'}
        </button>
      )}
      </div>
    </form>
  );
}
