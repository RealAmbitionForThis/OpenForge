'use client';

import { useState, useEffect } from 'react';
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

function cleanupLabel(cleanup) {
  if (!cleanup) return null;
  const status = cleanup.status;
  if (status === 'clean') return `cleanup: clean (cycle ${cleanup.doneCycle || cleanup.cycle})`;
  if (status === 'stopped') return `cleanup: stopped (cycle ${cleanup.doneCycle || cleanup.cycle})`;
  if (status === 'fixing') return `cleanup: cycle ${cleanup.cycle}/${cleanup.maxCycles} — ${cleanup.actionable} issues`;
  return `cleanup: cycle ${cleanup.cycle}/${cleanup.maxCycles}`;
}

function formatElapsed(ms) {
  if (!ms || ms < 0) return null;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return `${m}m ${rem}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function StatusBar() {
  useQueueStatus();
  useMonitor();
  const [now, setNow] = useState(Date.now());
  const [profiles, setProfiles] = useState({});
  const [activeModel, setActiveModel] = useState('');
  const runningAgent = useStore((s) => s.runningAgent);
  const queuedCount = useStore((s) => s.queuedCount);
  const completedCount = useStore((s) => s.completedCount);
  const failedCount = useStore((s) => s.failedCount);
  const totalTokens = useStore((s) => s.totalTokens);
  const promptTokens = useStore((s) => s.promptTokens);
  const completionTokens = useStore((s) => s.completionTokens);
  const pipelineStartedAt = useStore((s) => s.pipelineStartedAt);
  const monitor = useStore((s) => s.monitor);
  const toggleMonitorPanel = useStore((s) => s.toggleMonitorPanel);
  const cleanup = useStore((s) => s.cleanup);
  const phaseTokens = useStore((s) => s.phaseTokens);

  useEffect(() => {
    fetch('/api/config')
      .then(r => r.json())
      .then(cfg => {
        setProfiles(cfg.models?.profiles || {});
        setActiveModel(cfg.models?.active || '');
      })
      .catch(() => {});
  }, []);

  async function handleModelSwitch(e) {
    const newModel = e.target.value;
    setActiveModel(newModel);
    try {
      await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ models: { active: newModel } }),
      });
    } catch {}
  }

  useEffect(() => {
    if (!pipelineStartedAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [pipelineStartedAt]);

  const memUsed = monitor?.memory?.heapUsed;
  const memThreshold = monitor?.memory?.thresholdMb;
  const ops = monitor?.activeOperations || [];
  const top = longestOp(ops);

  const elapsed = pipelineStartedAt ? now - pipelineStartedAt : 0;
  const elapsedSec = elapsed / 1000;
  const tps = elapsedSec > 1 && totalTokens > 0 ? (totalTokens / elapsedSec).toFixed(1) : null;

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
      {cleanup && (
        <span style={{ color: cleanup.status === 'clean' ? '#22c55e' : cleanup.status === 'stopped' ? '#f59e0b' : '#818cf8' }}>
          {cleanupLabel(cleanup)}
        </span>
      )}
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
      <span style={{ marginLeft: 'auto', display: 'flex', gap: 10, alignItems: 'center' }}>
        <span>
          tokens: {totalTokens.toLocaleString()}
          {totalTokens > 0 && (
            <span style={{ color: '#52525b' }}> ({promptTokens.toLocaleString()} in / {completionTokens.toLocaleString()} out)</span>
          )}
        </span>
        {tps && <span style={{ color: '#60a5fa' }}>{tps} t/s</span>}
        {Object.keys(phaseTokens).length > 0 && (
          <span style={{ color: '#52525b' }}>
            {Object.entries(phaseTokens).map(([p, t]) =>
              `${p}: ${t >= 1000 ? (t / 1000).toFixed(1) + 'K' : t}`
            ).join(' | ')}
          </span>
        )}
        {pipelineStartedAt && <span style={{ color: '#71717a' }}>{formatElapsed(elapsed)}</span>}
      </span>
      {Object.keys(profiles).length > 0 && (
        <select
          value={activeModel}
          onChange={handleModelSwitch}
          style={{
            background: '#18181b',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 4,
            color: '#e4e4e7',
            fontSize: 11,
            fontFamily: 'monospace',
            padding: '1px 4px',
            cursor: 'pointer',
            outline: 'none',
            maxWidth: 160,
          }}
          title="Switch active model"
        >
          {Object.entries(profiles).map(([key, p]) => (
            <option key={key} value={key}>{p.display_name || key}</option>
          ))}
        </select>
      )}
      <ProjectRootPicker />
    </div>
  );
}
