'use client';

import { useEffect, useRef } from 'react';
import { useStore } from '../lib/store.js';

// Polls /api/monitor every 2s and pushes the snapshot into the store. Slower
// than queue-status polling on purpose — operation snapshots are heavier and
// the UI doesn't need sub-second resolution for a memory bar.
export function useMonitor({ enabled = true, intervalMs = 2000 } = {}) {
  const setMonitor = useStore((s) => s.setMonitor);
  const ref = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await fetch('/api/monitor', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setMonitor(data);
      } catch {
        // network error during dev — leave previous snapshot in place
      }
    };
    tick();
    ref.current = setInterval(tick, intervalMs);
    return () => {
      cancelled = true;
      if (ref.current) clearInterval(ref.current);
    };
  }, [enabled, intervalMs, setMonitor]);
}
