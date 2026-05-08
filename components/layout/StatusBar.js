'use client';

import { useStore } from '../../lib/store.js';
import { useQueueStatus } from '../../hooks/useQueueStatus.js';
import { useMonitor } from '../../hooks/useMonitor.js';
import { ProjectRootPicker } from './ProjectRootPicker.js';

function memoryColor(used, threshold) {
  if (!threshold) return '#a1a1aa';
  if (used > threshold) return '#ef4444';
  if (used > threshold * 0.7) return '#f59e0b';
  return '#a1a1aa';
}

function longestOp(ops) {
  if (!ops || ops.length === 0) return null;
  return [...ops].sort((a, b) => b.elapsed - a.elapsed)[0];
}

export function StatusBar() {
  useQueueStatus();
  useMonitor();
  const runningAgent = useStore((s) => s.runningAgent);
  const queuedCount = useStore((s) => s.queuedCount);
  const completedCount = useStore((s) => s.completedCount);
  const failedCount = useStore((s) => s.failedCount);
  const totalTokens = useStore((s) => s.totalTokens);
  const monitor = useStore((s) => s.monitor);
  const toggleMonitorPanel = useStore((s) => s.toggleMonitorPanel);

  const memUsed = monitor?.memory?.heapUsed;
  const memThreshold = monitor?.memory?.thresholdMb;
  const ops = monitor?.activeOperations || [];
  const top = longestOp(ops);

  return (
    <div style={{ height: 28, borderTop: '1px solid rgba(255,255,255,0.08)', background: '#0a0a0f', padding: '0 16px', display: 'flex', alignItems: 'center', gap: 16, color: '#a1a1aa', fontSize: 11, fontFamily: 'monospace' }}>
      {runningAgent ? (
        <span>
          <span style={{ color: '#22c55e' }}>● running:</span> {runningAgent.agent}
          {runningAgent.duration ? ` (${Math.round(runningAgent.duration / 100) / 10}s)` : ''}
        </span>
      ) : (
        <span style={{ color: '#71717a' }}>○ idle</span>
      )}
      <span>queued: {queuedCount}</span>
      <span>done: {completedCount}</span>
      {failedCount > 0 && <span style={{ color: '#ef4444' }}>failed: {failedCount}</span>}
      <button
        type="button"
        onClick={toggleMonitorPanel}
        style={{ background: 'transparent', border: 'none', color: '#a1a1aa', font: 'inherit', cursor: 'pointer', padding: 0 }}
        title="Click to toggle operations panel"
      >
        ops: {ops.length}{top ? ` (${top.name}: ${Math.round(top.elapsed / 100) / 10}s)` : ''}
      </button>
      {memUsed != null && (
        <span style={{ color: memoryColor(memUsed, memThreshold) }}>
          ram: {memUsed}MB
        </span>
      )}
      <span style={{ marginLeft: 'auto' }}>tokens: {totalTokens.toLocaleString()}</span>
      <ProjectRootPicker />
    </div>
  );
}
