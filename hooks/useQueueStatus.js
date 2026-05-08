'use client';

import { useEffect } from 'react';
import { useStore } from '../lib/store.js';

export function useQueueStatus(interval = 1000) {
  const sessionId = useStore((s) => s.sessionId);
  const setQueueStatus = useStore((s) => s.setQueueStatus);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const url = sessionId ? `/api/queue?session=${encodeURIComponent(sessionId)}` : '/api/queue';
        const res = await fetch(url);
        const data = await res.json();
        if (!cancelled) setQueueStatus(data);
      } catch {
        // silent — endpoint can be temporarily unreachable in dev
      }
    }

    poll();
    const id = setInterval(poll, interval);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [interval, sessionId, setQueueStatus]);
}
