'use client';

import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useStore } from '../../lib/store.js';

const MODES = [
  { id: 'build', label: 'Build' },
  { id: 'plan', label: 'Plan' },
  { id: 'review', label: 'Review' },
  { id: 'audit', label: 'Audit' },
  { id: 'goal', label: 'Goal' },
];

export function Sidebar() {
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);
  const sessionTitle = useStore((s) => s.sessionTitle);
  const setSession = useStore((s) => s.setSession);
  const path = usePathname();
  const router = useRouter();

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
