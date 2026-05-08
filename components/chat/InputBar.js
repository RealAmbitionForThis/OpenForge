'use client';

import { useState } from 'react';
import { useStore } from '../../lib/store.js';
import { useChatSSE } from '../../hooks/useChatSSE.js';

export function InputBar() {
  const [value, setValue] = useState('');
  const { sendMessage } = useChatSSE();
  const streamingMessageId = useStore((s) => s.streamingMessageId);
  const autoModeActive = useStore((s) => s.autoModeActive);
  const bypassApprovals = useStore((s) => s.bypassApprovals);
  const toggleBypassApprovals = useStore((s) => s.toggleBypassApprovals);
  const openSlashPalette = useStore((s) => s.openSlashPalette);
  const disabled = !!streamingMessageId || autoModeActive;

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
    sendMessage(text);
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
        placeholder={disabled ? (autoModeActive ? 'Auto-mode running...' : 'Streaming reply...') : 'Ask OpenForge anything (Shift+Enter for newline)'}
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
      <button
        type="submit"
        disabled={disabled || !value.trim()}
        style={{
          padding: '0 16px',
          background: disabled || !value.trim() ? 'rgba(255,255,255,0.04)' : '#6366f1',
          color: disabled || !value.trim() ? '#71717a' : 'white',
          border: 'none',
          borderRadius: 6,
          fontSize: 13,
          fontWeight: 500,
          cursor: disabled || !value.trim() ? 'not-allowed' : 'pointer',
        }}
      >
        Send
      </button>
      </div>
    </form>
  );
}
