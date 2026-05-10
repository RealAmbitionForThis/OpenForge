'use client';

import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useStore } from '../../lib/store.js';

const MODES = [
  { id: 'chat', label: 'Chat', phases: ['chat'] },
  { id: 'build', label: 'Build', phases: ['understand', 'plan', 'execute', 'report'] },
  { id: 'plan', label: 'Plan', phases: ['understand', 'plan', 'report'] },
  { id: 'review', label: 'Review', phases: ['understand', 'review', 'report'] },
  { id: 'audit', label: 'Audit', phases: ['understand', 'review', 'report'] },
  { id: 'goal', label: 'Goal', phases: ['understand', 'plan', 'council', 'execute', 'report'] },
];

const PHASE_ICONS = {
  chat: { label: 'Chat', color: '#38bdf8' },
  understand: { label: 'Scan', color: '#60a5fa' },
  plan: { label: 'Plan', color: '#a78bfa' },
  council: { label: 'Council', color: '#ec4899' },
  execute: { label: 'Code', color: '#22c55e' },
  review: { label: 'Review', color: '#f59e0b' },
  report: { label: 'Report', color: '#6366f1' },
};

export function Sidebar() {
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);
  const currentPhase = useStore((s) => s.currentPhase);
  const sessionTitle = useStore((s) => s.sessionTitle);
  const setSession = useStore((s) => s.setSession);
  const path = usePathname();
  const router = useRouter();
  const activeMode = MODES.find((m) => m.id === mode) || MODES[0];
  const activePhase = (currentPhase || '').split(':')[0];

  // POST /api/sessions creates a fresh session on disk; we hydrate the store
  // and route to /chat so the user sees an empty input ready to go.
  async function newChat() {
    try {
      const res = await fetch('/api/sessions', { method: 'POST' });
      if (!res.ok) return;
      const session = await res.json();
      setSession(session);
      if (path !== '/chat') router.push('/chat');
    } catch {
      // best-effort; user can refresh if it doesn't take
    }
  }

  return (
    <aside style={{ width: 240, borderRight: '1px solid rgba(255,255,255,0.08)', background: '#0a0a0f', padding: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div style={{ color: '#e4e4e7', fontWeight: 600, fontSize: 16 }}>OpenForge</div>
        <div style={{ color: '#71717a', fontSize: 12, marginTop: 4 }}>{sessionTitle || 'No active session'}</div>
      </div>

      <button
        type="button"
        onClick={newChat}
        style={{
          padding: '8px 12px', borderRadius: 6,
          background: 'rgba(99,102,241,0.18)', color: '#e4e4e7',
          border: '1px solid rgba(99,102,241,0.5)',
          fontSize: 13, cursor: 'pointer', textAlign: 'left',
        }}
      >
        + New chat
      </button>

      <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <Link href="/" style={navStyle(path === '/' || path?.startsWith('/(chat)'))}>Chat</Link>
        <Link href="/plan" style={navStyle(path === '/plan')}>Plan</Link>
        <Link href="/council" style={navStyle(path === '/council')}>Council</Link>
        <Link href="/review" style={navStyle(path === '/review')}>Review</Link>
        <Link href="/sessions" style={navStyle(path === '/sessions')}>Sessions</Link>
        <Link href="/settings" style={navStyle(path === '/settings')}>Settings</Link>
      </nav>

      <div style={{ marginTop: 'auto' }}>
        <div style={{ color: '#71717a', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>Mode</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              style={pillStyle(m.id === mode)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div style={{ marginTop: 10, padding: '8px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
            {activeMode.phases.map((p, i) => {
              const info = PHASE_ICONS[p];
              const isActive = activePhase === p;
              const phaseIdx = activeMode.phases.indexOf(activePhase);
              const isDone = phaseIdx > -1 && i < phaseIdx;
              return (
                <div key={p} style={{ display: 'flex', alignItems: 'center' }}>
                  <div style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                  }}>
                    <div style={{
                      width: 22, height: 22, borderRadius: '50%',
                      background: isActive ? info.color : isDone ? `${info.color}44` : 'rgba(255,255,255,0.06)',
                      border: `2px solid ${isActive ? info.color : isDone ? info.color : 'rgba(255,255,255,0.1)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 8, color: isActive ? '#0a0a0f' : isDone ? info.color : '#52525b',
                      fontWeight: 700,
                      animation: isActive ? 'forge-blink 1.5s ease-in-out infinite' : 'none',
                    }}>
                      {isDone ? '✓' : i + 1}
                    </div>
                    <span style={{
                      fontSize: 8, color: isActive ? info.color : isDone ? '#a1a1aa' : '#52525b',
                      fontWeight: isActive ? 600 : 400, letterSpacing: 0.3,
                    }}>
                      {info.label}
                    </span>
                  </div>
                  {i < activeMode.phases.length - 1 && (
                    <div style={{
                      width: 12, height: 1, marginBottom: 12,
                      background: isDone ? info.color : 'rgba(255,255,255,0.1)',
                    }} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}

function navStyle(active) {
  return {
    display: 'block',
    padding: '8px 10px',
    borderRadius: 6,
    color: active ? '#e4e4e7' : '#a1a1aa',
    background: active ? 'rgba(99,102,241,0.12)' : 'transparent',
    textDecoration: 'none',
    fontSize: 13,
  };
}

function pillStyle(active) {
  return {
    padding: '4px 10px',
    border: '1px solid ' + (active ? '#6366f1' : 'rgba(255,255,255,0.08)'),
    borderRadius: 999,
    background: active ? 'rgba(99,102,241,0.18)' : 'transparent',
    color: active ? '#e4e4e7' : '#a1a1aa',
    fontSize: 11,
    cursor: 'pointer',
  };
}
