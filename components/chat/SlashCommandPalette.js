'use client';

import { useState, useEffect, useRef } from 'react';
import { useStore } from '../../lib/store.js';

const COMMANDS = [
  { id: '/mode build', label: '/mode build', description: 'understand → plan → execute → report' },
  { id: '/mode plan', label: '/mode plan', description: 'understand → plan → report (no writes)' },
  { id: '/mode review', label: '/mode review', description: 'understand → specialists → report' },
  { id: '/mode audit', label: '/mode audit', description: 'full specialist panel' },
  { id: '/mode council', label: '/mode council', description: 'understand → plan → council → report' },
  { id: '/mode goal', label: '/mode goal', description: 'understand → plan → council → execute → report' },
  { id: '/coding careful', label: '/coding careful', description: 'Default — measured, verifies after each step' },
  { id: '/coding fast', label: '/coding fast', description: 'Move quickly, fewer verification steps' },
  { id: '/coding strict', label: '/coding strict', description: 'Stricter checks, more conservative' },
  { id: '/coding paranoid', label: '/coding paranoid', description: 'Maximum verification on every change' },
  { id: '/coding refactor', label: '/coding refactor', description: 'Restructure without changing behavior' },
  { id: '/coding fix', label: '/coding fix', description: 'Targeted bug fix, minimal scope' },
  { id: '/council', label: '/council', description: 'Launch council on the current plan' },
  { id: '/undo', label: '/undo', description: 'Revert the last file change' },
  { id: '/clear', label: '/clear', description: 'Clear the message list (session preserved)' },
  { id: '/export', label: '/export', description: 'Export this session as markdown' },
];

export function SlashCommandPalette() {
  const open = useStore((s) => s.slashPaletteOpen);
  const filter = useStore((s) => s.slashPaletteFilter);
  const openPalette = useStore((s) => s.openSlashPalette);
  const closePalette = useStore((s) => s.closeSlashPalette);
  const setFilter = useStore((s) => s.setSlashPaletteFilter);
  const inputRef = useRef(null);
  const setMode = useStore((s) => s.setMode);
  const setCodingMode = useStore((s) => s.setCodingMode);
  const reset = useStore((s) => s.reset);

  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) closePalette(); else openPalette('');
      } else if (e.key === 'Escape' && open) {
        closePalette();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, openPalette, closePalette]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  function execute(cmd) {
    if (cmd.startsWith('/mode ')) setMode(cmd.slice(6));
    else if (cmd.startsWith('/coding ')) setCodingMode(cmd.slice(8));
    else if (cmd === '/clear') reset();
    else if (cmd === '/undo') fetch('/api/undo', { method: 'POST' }).catch(() => {});
    closePalette();
  }

  if (!open) return null;

  const results = COMMANDS.filter((c) =>
    !filter || c.label.toLowerCase().includes(filter.toLowerCase()) || c.description.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div
      onClick={closePalette}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 100 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: 480, background: '#141420', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.6)' }}
      >
        <input
          ref={inputRef}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Slash command..."
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) execute(results[0].id);
          }}
          style={{ width: '100%', padding: '12px 14px', background: 'transparent', border: 'none', color: '#e4e4e7', fontSize: 14, outline: 'none', fontFamily: 'monospace' }}
        />
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', maxHeight: 320, overflow: 'auto' }}>
          {results.length === 0 ? (
            <div style={{ padding: 14, color: '#71717a', fontSize: 12 }}>No matching commands</div>
          ) : (
            results.map((c) => (
              <button
                key={c.id}
                onClick={() => execute(c.id)}
                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px', background: 'transparent', border: 'none', color: '#e4e4e7', cursor: 'pointer', fontFamily: 'monospace', fontSize: 13 }}
              >
                <div style={{ color: '#e4e4e7' }}>{c.label}</div>
                <div style={{ color: '#71717a', fontSize: 11 }}>{c.description}</div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
