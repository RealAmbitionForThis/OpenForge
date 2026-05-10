'use client';

import { useStore } from '../../lib/store.js';

const PHASE_LABELS = {
  understand: 'Understanding codebase',
  plan: 'Planning steps',
  execute: 'Executing changes',
  review: 'Reviewing code',
  council: 'Council debating',
  report: 'Generating report',
};

const PHASE_COLORS = {
  understand: '#60a5fa',
  plan: '#a78bfa',
  execute: '#22c55e',
  review: '#f59e0b',
  council: '#ec4899',
  report: '#6366f1',
};

export function PhaseBanner() {
  const currentPhase = useStore((s) => s.currentPhase);
  const runningAgent = useStore((s) => s.runningAgent);
  const councilActive = useStore((s) => s.councilActive);
  const councilRound = useStore((s) => s.councilRound);
  const councilSpeaker = useStore((s) => s.councilSpeaker);
  const councilConvergence = useStore((s) => s.councilConvergence);
  const councilMembers = useStore((s) => s.councilMembers);
  const streamingMessageId = useStore((s) => s.streamingMessageId);

  if (!streamingMessageId && !currentPhase && !councilActive) return null;

  const phaseName = (currentPhase || '').split(':')[0];
  const label = PHASE_LABELS[phaseName] || phaseName;
  const color = PHASE_COLORS[phaseName] || '#6366f1';

  return (
    <div style={{
      padding: '8px 16px',
      background: `${color}0a`,
      borderBottom: `1px solid ${color}33`,
      display: 'flex', alignItems: 'center', gap: 12,
      fontSize: 12, fontFamily: 'monospace',
    }}>
      {currentPhase && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{
            width: 6, height: 6, borderRadius: '50%', background: color,
            animation: 'forge-blink 1.5s ease-in-out infinite',
          }} />
          <span style={{ color, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, fontSize: 10 }}>
            {label}
          </span>
        </div>
      )}

      {runningAgent && (
        <span style={{ color: '#a1a1aa' }}>
          agent: <span style={{ color: '#e4e4e7' }}>{runningAgent.agent}</span>
        </span>
      )}

      {councilActive && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: currentPhase ? 0 : 0 }}>
          <span style={{ color: '#ec4899' }}>
            round {councilRound}
          </span>
          {councilSpeaker && (
            <span style={{ color: '#a1a1aa' }}>
              speaking: <span style={{ color: '#e4e4e7' }}>{councilSpeaker}</span>
            </span>
          )}
          {councilMembers?.length > 0 && (
            <span style={{ color: '#71717a' }}>
              ({councilMembers.length} members)
            </span>
          )}
          {councilConvergence && (
            <span style={{ color: councilConvergence.converged ? '#22c55e' : '#f59e0b' }}>
              {councilConvergence.converged ? 'converged' : `${councilConvergence.agreedCount}/${councilConvergence.totalAgents} agree`}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
