'use client';

import { useEffect } from 'react';
import { useStore } from '../lib/store.js';

export function useHealthCheck(interval = 10000) {
  const setHealth = useStore((s) => s.setHealth);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const res = await fetch('/api/health');
        const data = await res.json();
        if (!cancelled) setHealth(data);
      } catch {
        if (!cancelled) setHealth({ ok: false, model: null, testMode: false });
      }
    }

    check();
    const id = setInterval(check, interval);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [interval, setHealth]);
}
