'use client';

import { useStore } from '../../lib/store.js';

export function ProgressBar() {
  const stepIndex = useStore((s) => s.executeStepIndex);
  const stepTotal = useStore((s) => s.executeStepTotal);
  const totalTokens = useStore((s) => s.totalTokens);
  const pipelineStartedAt = useStore((s) => s.pipelineStartedAt);

  if (!stepTotal || stepTotal === 0) return null;

  const pct = Math.min(100, Math.round((stepIndex / stepTotal) * 100));
  const remaining = estimateRemaining(stepIndex, stepTotal, pipelineStartedAt);

  return (
    <div style={{ height: 2, background: 'rgba(255,255,255,0.05)', position: 'relative' }}>
      <div
        style={{
          height: '100%',
          width: `${pct}%`,
          background: '#3b82f6',
          transition: 'width 0.3s ease',
        }}
      />
      {remaining && (
        <span style={{
          position: 'absolute', right: 4, top: 4, fontSize: 10,
          color: '#71717a', fontFamily: 'monospace',
        }}>
          ~{remaining}
        </span>
      )}
    </div>
  );
}

function estimateRemaining(completed, total, startedAt) {
  if (!startedAt || completed < 1 || completed >= total) return null;
  const elapsed = Date.now() - startedAt;
  const perStep = elapsed / completed;
  const remainingSec = Math.round((perStep * (total - completed)) / 1000);
  if (remainingSec < 60) return `${remainingSec}s`;
  return `${Math.round(remainingSec / 60)}m`;
}
