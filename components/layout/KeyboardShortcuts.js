'use client';

import { useEffect } from 'react';
import { useStore } from '../../lib/store.js';

export function KeyboardShortcuts() {
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.ctrlKey && e.key === '.') {
        e.preventDefault();
        useStore.setState((s) => ({ artifactPanelOpen: !s.artifactPanelOpen }));
      }
      if (e.key === 'Escape') {
        const state = useStore.getState();
        if (state.slashPaletteOpen) {
          useStore.setState({ slashPaletteOpen: false, slashPaletteFilter: '' });
        } else if (state.monitorPanelOpen) {
          useStore.setState({ monitorPanelOpen: false });
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return null;
}
