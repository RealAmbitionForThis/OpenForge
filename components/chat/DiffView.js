'use client';

import dynamic from 'next/dynamic';

const ReactDiffViewer = dynamic(() => import('react-diff-viewer-continued'), { ssr: false });

const DARK_STYLES = {
  variables: {
    dark: {
      diffViewerBackground: '#0a0a0f',
      diffViewerColor: '#e4e4e7',
      addedBackground: 'rgba(34, 197, 94, 0.12)',
      addedColor: '#bbf7d0',
      removedBackground: 'rgba(239, 68, 68, 0.12)',
      removedColor: '#fecaca',
      wordAddedBackground: 'rgba(34, 197, 94, 0.3)',
      wordRemovedBackground: 'rgba(239, 68, 68, 0.3)',
      gutterBackground: '#141420',
      gutterColor: '#71717a',
    },
  },
};

export function DiffView({ oldText = '', newText = '', splitView = false }) {
  return (
    <div style={{ fontSize: 12, fontFamily: 'monospace', borderRadius: 4, overflow: 'hidden' }}>
      <ReactDiffViewer
        oldValue={oldText}
        newValue={newText}
        splitView={splitView}
        useDarkTheme={true}
        styles={DARK_STYLES}
      />
    </div>
  );
}
