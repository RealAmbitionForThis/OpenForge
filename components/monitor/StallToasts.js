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
    <div style={{ position: 'fixed', bottom: 56, right: 16, display: 'flex', flexDirection: 'column', gap: 6, zIndex: 95 }}>
      {items.map((n) => (
        <div key={n.id} style={{
          background: '#451a03', color: '#fde68a', padding: '8px 12px', borderRadius: 6,
          fontSize: 12, fontFamily: 'monospace', maxWidth: 380,
          border: '1px solid rgba(245,158,11,0.4)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8,
        }}>
          <span>{n.message}</span>
          <button type="button" onClick={() => remove(n.id)} style={{ background: 'transparent', border: 'none', color: '#fde68a', cursor: 'pointer' }}>×</button>
        </div>
      ))}
    </div>
  );
}
