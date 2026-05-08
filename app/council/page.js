'use client';

import { useStore } from '../../lib/store.js';

export default function CouncilPage() {
  const active = useStore((s) => s.councilActive);
  const round = useStore((s) => s.councilRound);
  const members = useStore((s) => s.councilMembers);
  const statements = useStore((s) => s.councilStatements);
  const votes = useStore((s) => s.councilVotes);
  const verdict = useStore((s) => s.councilVerdict);
  const speaker = useStore((s) => s.councilSpeaker);
  const categories = useStore((s) => s.councilCategories);
  const reason = useStore((s) => s.councilReason);
  const convergence = useStore((s) => s.councilConvergence);

  if (!active && !verdict) {
    return (
      <div style={{ flex: 1, padding: 24, color: '#71717a' }}>
        <h1 style={{ marginTop: 0, color: '#e4e4e7', fontSize: 18 }}>Council</h1>
        <p style={{ fontSize: 13 }}>No active council session. Start one with <code style={{ color: '#a1a1aa' }}>/council</code> in chat or click "Launch Council" on a plan.</p>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, padding: 24, overflow: 'auto', color: '#e4e4e7' }}>
      {/* No "of N" denominator — debate runs until consensus or hard cap. */}
      <h1 style={{ marginTop: 0, fontSize: 18 }}>Council session — round {round}</h1>

      {(categories?.length > 0 || reason) && (
        <div style={{ marginTop: 12, padding: 12, background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 8 }}>
          {categories?.length > 0 && (
            <div style={{ fontSize: 12, color: '#a5b4fc', marginBottom: 4 }}>
              Task categories detected:{' '}
              {categories.map((c, i) => (
                <span key={c.name}>
                  {i > 0 ? ', ' : ''}
                  <span style={{ color: '#e4e4e7', fontWeight: 600 }}>{c.name}</span>
                  {typeof c.confidence === 'number' && (
                    <span style={{ color: '#71717a', fontSize: 11 }}> ({Math.round(c.confidence * 100)}%)</span>
                  )}
                </span>
              ))}
            </div>
          )}
          <div style={{ fontSize: 12, color: '#a1a1aa' }}>
            Council members ({members.length}): <code style={{ color: '#e4e4e7' }}>{members.join(', ')}</code>
          </div>
          {reason && (
            <div style={{ fontSize: 11, color: '#71717a', marginTop: 4 }}>{reason}</div>
          )}
        </div>
      )}

      {convergence && (
        <ConvergenceIndicator convergence={convergence} totalMembers={members.length} />
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12, marginTop: 16 }}>
        {members.map((m) => (
          <div key={m} style={{ background: '#141420', border: '1px solid ' + (speaker === m ? '#6366f1' : 'rgba(255,255,255,0.08)'), borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 12, textTransform: 'uppercase', color: '#71717a', letterSpacing: 1 }}>{m}</div>
            <div style={{ marginTop: 8, fontSize: 13, whiteSpace: 'pre-wrap', color: '#e4e4e7', minHeight: 40 }}>
              {statements[m] || (speaker === m ? '...' : '(waiting)')}
            </div>
          </div>
        ))}
      </div>

      {votes.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <h2 style={{ fontSize: 14, color: '#a1a1aa' }}>Votes</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {votes.map((v, i) => (
              <div key={i} style={{ fontSize: 13 }}>
                <span style={{ color: '#71717a' }}>{v.agent}:</span> <span style={{ color: voteColor(v.vote) }}>{v.vote}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {verdict && (
        <div style={{ marginTop: 24, padding: 16, background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8 }}>
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Verdict: {verdict.result}</h2>
          {verdict.changes?.length > 0 && (
            <ol style={{ paddingLeft: 20 }}>
              {verdict.changes.map((c, i) => <li key={i} style={{ fontSize: 13 }}>{c}</li>)}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

function ConvergenceIndicator({ convergence, totalMembers }) {
  const { converged, reason, agreedCount, totalAgents, remainingDispute } = convergence;
  const total = totalAgents || totalMembers || 0;
  let banner;
  let color;
  let bg;

  if (converged && reason === 'unanimous') {
    banner = `Agreed: ${agreedCount}/${total} agents — Converged (unanimous)`;
    color = '#22c55e';
    bg = 'rgba(34,197,94,0.08)';
  } else if (converged && reason === 'genuine_tradeoff') {
    banner = `Agreed: ${total}/${total} agents — Genuine trade-off, escalate to user`;
    color = '#eab308';
    bg = 'rgba(234,179,8,0.08)';
  } else if (converged && reason === 'stale') {
    banner = `Stale: no new arguments for the configured threshold — presenting both positions`;
    color = '#eab308';
    bg = 'rgba(234,179,8,0.08)';
  } else if (converged && reason === 'hard_cap') {
    banner = `Hard cap reached without consensus — synthesizer summary follows`;
    color = '#ef4444';
    bg = 'rgba(239,68,68,0.08)';
  } else {
    banner = `Agreed: ${agreedCount}/${total} agents | Remaining dispute: ${remainingDispute || '—'}`;
    color = '#a5b4fc';
    bg = 'rgba(99,102,241,0.08)';
  }

  return (
    <div style={{ marginTop: 12, padding: 10, background: bg, border: `1px solid ${color}33`, borderRadius: 6, fontSize: 12, color }}>
      {banner}
    </div>
  );
}

function voteColor(v) {
  if (v === 'approve') return '#22c55e';
  if (v === 'approve_with_changes') return '#eab308';
  if (v === 'reject') return '#ef4444';
  return '#71717a';
}
