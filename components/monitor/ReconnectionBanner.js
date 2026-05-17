'use client';

import { useStore } from '../../lib/store.js';

export function ReconnectionBanner() {
  const lost = useStore((s) => s.connectionLost);
  if (!lost) return null;
  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0,
      padding: 'var(--space-2) var(--space-4)',
      background: '#7f1d1d', color: '#fee2e2',
      fontSize: 'var(--font-size-section)', textAlign: 'center',
      zIndex: 100, fontFamily: 'var(--font-mono)',
      animation: 'forge-fade-in 150ms ease-out',
    }}>
      Connection lost. Reconnecting…
    </div>
  );
}
