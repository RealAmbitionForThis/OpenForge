'use client';

import { useEffect } from 'react';
import { useStore } from '../../lib/store.js';

const AUTO_DISMISS_MS = 8000;

export function StallToasts() {
  const items = useStore((s) => s.stallNotifications);
  const remove = useStore((s) => s.removeStallNotification);

  useEffect(() => {
    if (!items?.length) return undefined;
    const timers = items.map((n) => setTimeout(() => remove(n.id), AUTO_DISMISS_MS));
    return () => { for (const t of timers) clearTimeout(t); };
  }, [items, remove]);

  if (!items?.length) return null;

  return (
    <div style={{
      position: 'fixed', bottom: 56, right: 'var(--space-4)',
      display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', zIndex: 95,
    }}>
      {items.map((n) => (
        <div key={n.id} style={{
          background: '#451a03', color: '#fde68a',
          padding: 'var(--space-2) var(--space-3)',
          borderRadius: 'var(--radius-card)',
          fontSize: 'var(--font-size-name)', fontFamily: 'var(--font-mono)', maxWidth: 380,
          border: '1px solid rgba(245,158,11,0.4)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-2)',
          animation: 'forge-slide-down 100ms ease-out',
        }}>
          <span>{n.message}</span>
          <button type="button" onClick={() => remove(n.id)} style={{ background: 'transparent', border: 'none', color: '#fde68a', cursor: 'pointer' }}>×</button>
        </div>
      ))}
    </div>
  );
}
