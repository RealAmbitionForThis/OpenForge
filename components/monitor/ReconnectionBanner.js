'use client';

import { useStore } from '../../lib/store.js';

export function ReconnectionBanner() {
  const lost = useStore((s) => s.connectionLost);
  if (!lost) return null;
  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, padding: '8px 16px',
      background: '#7f1d1d', color: '#fee2e2', fontSize: 13, textAlign: 'center',
      zIndex: 100, fontFamily: 'monospace',
    }}>
      Connection lost. Reconnecting…
    </div>
  );
}
