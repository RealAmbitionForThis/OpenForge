'use client';

import { useState, useEffect } from 'react';
import { useStore } from '../../lib/store.js';
import { useQueueStatus } from '../../hooks/useQueueStatus.js';
import { useMonitor } from '../../hooks/useMonitor.js';
import { ProjectRootPicker } from './ProjectRootPicker.js';
import { getTokenRate } from '../../lib/util/token-rate.js';

const TICK_MS = 250;

function memoryColor(used, threshold) {
  if (!threshold) return 'var(--text-section)';
  if (used > threshold) return '#ef4444';
  if (used > threshold * 0.7) return '#f59e0b';
  return 'var(--text-section)';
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

function formatCompactTokens(n) {
  if (n == null) return '0';
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}K`;
  return `${(n / 1_000_000).toFixed(2)}M`;
}

export function StatusBar() {
  useQueueStatus();
  useMonitor();
  const [now, setNow] = useState(Date.now());
  const [profiles, setProfiles] = useState({});
  const [activeModel, setActiveModel] = useState('');
  const [liveRate, setLiveRate] = useState(0);

  const runningAgent = useStore((s) => s.runningAgent);
  const queuedCount = useStore((s) => s.queuedCount);
  const completedCount = useStore((s) => s.completedCount);
  const failedCount = useStore((s) => s.failedCount);
  const totalTokens = useStore((s) => s.totalTokens);
  const pipelineStartedAt = useStore((s) => s.pipelineStartedAt);
  const monitor = useStore((s) => s.monitor);
  const toggleMonitorPanel = useStore((s) => s.toggleMonitorPanel);
  const cleanup = useStore((s) => s.cleanup);
  const currentPhase = useStore((s) => s.currentPhase);
  const executeStepIndex = useStore((s) => s.executeStepIndex);
  const executeStepTotal = useStore((s) => s.executeStepTotal);
  const planSteps = useStore((s) => s.planSteps);
  const criticCycle = useStore((s) => s.criticCycle);
  const lastCompletedTokRate = useStore((s) => s.lastCompletedTokRate);
  const currentAgentStartedAt = useStore((s) => s.currentAgentStartedAt);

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
    if (!pipelineStartedAt && !runningAgent) return undefined;
    const id = setInterval(() => {
      setNow(Date.now());
      if (runningAgent) {
        setLiveRate(getTokenRate().getRate());
      } else {
        setLiveRate(0);
      }
    }, TICK_MS);
    return () => clearInterval(id);
  }, [pipelineStartedAt, runningAgent]);

  const memUsed = monitor?.memory?.heapUsed;
  const memThreshold = monitor?.memory?.thresholdMb;
  const ops = monitor?.activeOperations || [];
  const top = longestOp(ops);

  const elapsed = pipelineStartedAt ? now - pipelineStartedAt : 0;
  const callElapsed = currentAgentStartedAt ? now - currentAgentStartedAt : 0;

  const phaseRoot = (currentPhase || '').split(':')[0];
  const inExecute = phaseRoot === 'execute' && executeStepTotal > 0;
  const stepLabel = planSteps?.[executeStepIndex]?.description || '';
  const progressPct = inExecute ? Math.min(100, (executeStepIndex / Math.max(1, executeStepTotal)) * 100) : 0;

  const displayRate = runningAgent ? liveRate : lastCompletedTokRate;
  const rateLabel = runningAgent ? 'tok/s' : 'tok/s avg';

  return (
    <div
      style={{
        height: 28,
        borderTop: 'var(--border-faint)',
        background: 'var(--color-bg)',
        padding: '0 var(--space-4)',
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-4)',
        color: 'var(--text-section)',
        fontSize: 'var(--font-size-meta)',
        fontFamily: 'var(--font-mono)',
      }}
    >
      {runningAgent ? (
        <span>
          <span style={{ color: '#22c55e' }}>● running:</span> {runningAgent.agent}
          {callElapsed > 0 ? ` (${(callElapsed / 1000).toFixed(1)}s)` : ''}
        </span>
      ) : (
        <span style={{ color: 'var(--text-meta)' }}>○ idle</span>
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
        style={{ background: 'transparent', border: 'none', color: 'var(--text-section)', font: 'inherit', cursor: 'pointer', padding: 0 }}
        title="Click to toggle operations panel"
      >
        ops: {ops.length}{top ? ` (${top.name}: ${Math.round(top.elapsed / 100) / 10}s)` : ''}
      </button>
      {memUsed != null && (
        <span style={{ color: memoryColor(memUsed, memThreshold) }}>
          ram: {memUsed}MB
        </span>
      )}

      {inExecute && (
        <StepProgress
          index={executeStepIndex}
          total={executeStepTotal}
          label={stepLabel}
          critic={criticCycle}
          pct={progressPct}
        />
      )}

      <span style={{ marginLeft: 'auto', display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
        {displayRate > 0 && (
          <span style={{ color: '#60a5fa' }}>
            {displayRate.toFixed(1)} {rateLabel}
          </span>
        )}
        <span>{formatCompactTokens(totalTokens)} tokens</span>
        {pipelineStartedAt && <span style={{ color: 'var(--text-meta)' }}>{formatElapsed(elapsed)}</span>}
      </span>
      {Object.keys(profiles).length > 0 && (
        <select
          value={activeModel}
          onChange={handleModelSwitch}
          style={{
            background: '#18181b',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 'var(--radius-chip)',
            color: 'var(--text-body)',
            fontSize: 'var(--font-size-meta)',
            fontFamily: 'var(--font-mono)',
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

function StepProgress({ index, total, label, critic, pct }) {
  const text = label
    ? `Step ${Math.min(index + 1, total)} / ${total} — ${label}`
    : `Step ${Math.min(index + 1, total)} / ${total}`;
  const criticText = critic
    ? ` · Fix cycle ${critic.cycle}/${critic.maxCycles} (${critic.remaining} remaining)`
    : '';
  return (
    <span
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        minWidth: 220,
        maxWidth: 480,
        color: 'var(--text-section)',
      }}
      title={text + criticText}
    >
      <span
        style={{
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {text}
        {critic && <span style={{ color: '#f59e0b' }}>{criticText}</span>}
      </span>
      <span
        style={{
          height: 3,
          background: 'rgba(255,255,255,0.06)',
          borderRadius: 2,
          overflow: 'hidden',
        }}
      >
        <span
          style={{
            display: 'block',
            height: '100%',
            width: `${pct}%`,
            background: 'var(--color-accent)',
            transition: 'width 200ms ease-out',
          }}
        />
      </span>
    </span>
  );
}
