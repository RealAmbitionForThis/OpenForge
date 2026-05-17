'use client';

import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../lib/store.js';
import { getAgentColor } from '../../lib/agent-colors.js';

const POLL_MS = 5000;
const PHASE_COLOR = {
  understand: '#60a5fa',
  plan: '#a78bfa',
  council: '#8b5cf6',
  execute: '#6366f1',
  review: '#22c55e',
  verify: '#14b8a6',
  report: '#f59e0b',
  cleanup: '#ef4444',
  unknown: '#71717a',
};

function compact(n) {
  if (n == null) return '0';
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}K`;
  return `${(n / 1_000_000).toFixed(2)}M`;
}

function formatMs(ms) {
  if (!ms || ms < 0) return '—';
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const rem = Math.round(s % 60);
  return `${m}m ${rem}s`;
}

export function StatsPanel() {
  const sessionId = useStore((s) => s.sessionId);
  const runningAgent = useStore((s) => s.runningAgent);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!sessionId) return undefined;
    let cancelled = false;

    const fetchOnce = async () => {
      try {
        const res = await fetch(`/api/tokens?session=${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled) setData(json);
      } catch {
        // leave previous snapshot in place
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchOnce();
    let interval = null;
    if (runningAgent) {
      interval = setInterval(fetchOnce, POLL_MS);
    }
    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [sessionId, runningAgent]);

  if (loading && !data) {
    return <Empty hint="Loading session stats…" />;
  }
  if (!data || (data.total?.total ?? 0) === 0) {
    return <Empty hint="No tokens used yet this session." />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <SessionTotals data={data} />
      <PhaseBreakdown phases={data.phases || {}} totalTokens={data.total?.total || 0} />
      <AgentRanking topConsumers={data.topConsumers || []} agents={data.agents || []} />
      <PhaseTimings phases={data.phases || {}} agents={data.agents || []} />
    </div>
  );
}

function Card({ title, children }) {
  return (
    <section
      style={{
        background: 'var(--bg-block)',
        border: 'var(--border-faint)',
        borderRadius: 'var(--radius-card)',
        padding: 'var(--space-4)',
      }}
    >
      <h4
        style={{
          margin: 0,
          marginBottom: 'var(--space-3)',
          fontSize: 'var(--font-size-section)',
          fontWeight: 600,
          color: 'var(--text-section)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
        }}
      >
        {title}
      </h4>
      {children}
    </section>
  );
}

function SessionTotals({ data }) {
  const total = data.total || {};
  const totalCalls = (data.agents || []).length;
  const duration = data.duration || 0;
  const avgRate = duration > 0 ? (total.total / (duration / 1000)) : 0;
  return (
    <Card title="Session totals">
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
        <Stat label="Total tokens" value={compact(total.total || 0)} />
        <Stat label="LLM calls" value={String(totalCalls)} />
        <Stat label="Elapsed" value={formatMs(duration)} />
        <Stat label="Avg tok/s" value={avgRate > 0 ? avgRate.toFixed(1) : '—'} />
        <Stat label="Input" value={compact(total.prompt || 0)} small />
        <Stat label="Output" value={compact(total.completion || 0)} small />
      </div>
      {/* TODO: cost estimate when pricing config lands */}
    </Card>
  );
}

function Stat({ label, value, small }) {
  return (
    <div>
      <div style={{ fontSize: 'var(--font-size-meta)', color: 'var(--text-meta)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {label}
      </div>
      <div
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: small ? 16 : 20,
          color: 'var(--text-body)',
          marginTop: 2,
        }}
      >
        {value}
      </div>
    </div>
  );
}

function PhaseBreakdown({ phases, totalTokens }) {
  const entries = useMemo(() => {
    return Object.entries(phases)
      .map(([name, agg]) => ({ name, total: agg.total || 0, prompt: agg.prompt || 0, completion: agg.completion || 0, agentCount: agg.agentCount || 0 }))
      .filter((e) => e.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [phases]);

  if (entries.length === 0) {
    return null;
  }

  return (
    <Card title="Tokens per phase">
      <div
        style={{
          display: 'flex',
          height: 10,
          borderRadius: 'var(--radius-chip)',
          overflow: 'hidden',
          background: 'rgba(255,255,255,0.04)',
          marginBottom: 'var(--space-3)',
        }}
      >
        {entries.map((e) => {
          const pct = totalTokens > 0 ? (e.total / totalTokens) * 100 : 0;
          if (pct <= 0) return null;
          return (
            <span
              key={e.name}
              title={`${e.name}: ${compact(e.total)} tokens (${pct.toFixed(1)}%)`}
              style={{ width: `${pct}%`, background: PHASE_COLOR[e.name] || PHASE_COLOR.unknown }}
            />
          );
        })}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {entries.map((e) => {
          const pct = totalTokens > 0 ? (e.total / totalTokens) * 100 : 0;
          return (
            <div key={e.name} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--font-size-section)' }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 2,
                  background: PHASE_COLOR[e.name] || PHASE_COLOR.unknown,
                  flexShrink: 0,
                }}
              />
              <span style={{ color: 'var(--text-body)', minWidth: 80 }}>{e.name}</span>
              <span style={{ color: 'var(--text-meta)', fontSize: 'var(--font-size-meta)' }}>
                {e.agentCount} call{e.agentCount === 1 ? '' : 's'}
              </span>
              <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', color: 'var(--text-body)' }}>
                {compact(e.total)}
              </span>
              <span style={{ color: 'var(--text-meta)', fontSize: 'var(--font-size-meta)', minWidth: 48, textAlign: 'right' }}>
                {pct.toFixed(1)}%
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function AgentRanking({ topConsumers, agents }) {
  const data = useMemo(() => {
    if (topConsumers?.length) return topConsumers;
    const byName = new Map();
    for (const a of agents) {
      const cur = byName.get(a.name) || 0;
      byName.set(a.name, cur + (a.total || 0));
    }
    return [...byName.entries()]
      .map(([name, tokens]) => ({ name, tokens }))
      .sort((a, b) => b.tokens - a.tokens);
  }, [topConsumers, agents]);

  if (data.length === 0) return null;
  const max = data[0]?.tokens || 1;

  return (
    <Card title="Tokens per agent">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {data.map((row) => {
          const color = getAgentColor(row.name);
          const pct = (row.tokens / max) * 100;
          return (
            <div key={row.name} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
              <span style={{ color: 'var(--text-body)', fontSize: 'var(--font-size-section)', minWidth: 120, fontFamily: 'var(--font-mono)' }}>
                {row.name}
              </span>
              <span
                style={{
                  flex: 1,
                  height: 6,
                  background: 'rgba(255,255,255,0.04)',
                  borderRadius: 3,
                  overflow: 'hidden',
                  minWidth: 60,
                }}
              >
                <span style={{ display: 'block', height: '100%', width: `${pct}%`, background: color, opacity: 0.85 }} />
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-body)', fontSize: 'var(--font-size-section)', minWidth: 60, textAlign: 'right' }}>
                {compact(row.tokens)}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function PhaseTimings({ phases, agents }) {
  const phaseDurations = useMemo(() => {
    const map = new Map();
    for (const a of agents) {
      const phase = (a.phase || '').split(':')[0] || a.phase || 'unknown';
      const cur = map.get(phase) || { min: a.timestamp, max: a.timestamp };
      cur.min = Math.min(cur.min, a.timestamp);
      cur.max = Math.max(cur.max, a.timestamp);
      map.set(phase, cur);
    }
    return [...map.entries()]
      .map(([name, { min, max }]) => ({ name, ms: Math.max(0, max - min) }))
      .filter((e) => phases[e.name])
      .sort((a, b) => b.ms - a.ms);
  }, [agents, phases]);

  if (phaseDurations.length === 0) return null;

  return (
    <Card title="Time per phase">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {phaseDurations.map((e) => (
          <div key={e.name} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--font-size-section)' }}>
            <span
              style={{ width: 8, height: 8, borderRadius: 2, background: PHASE_COLOR[e.name] || PHASE_COLOR.unknown, flexShrink: 0 }}
            />
            <span style={{ color: 'var(--text-body)' }}>{e.name}</span>
            <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', color: 'var(--text-meta)' }}>
              {formatMs(e.ms)}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Empty({ hint }) {
  return <div style={{ color: 'var(--text-meta)', fontSize: 12, padding: 20, textAlign: 'center' }}>{hint}</div>;
}
