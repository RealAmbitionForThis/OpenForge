'use client';

import { useState, useEffect, useMemo } from 'react';
import { useStore } from '../../lib/store.js';
import { Markdown } from '../chat/Markdown.js';

const TAB_DEFS = [
  { id: 'council', label: 'Council', hasData: (s) => s.councilMembers?.length > 0 },
  { id: 'plan', label: 'Plan', hasData: (s) => s.planSteps?.length > 0 || s.plan || s.autoSelectedMode },
  { id: 'review', label: 'Review', hasData: (s) => s.findings?.length > 0 || s.healthScore != null },
  { id: 'report', label: 'Report', hasData: (s) => !!s.lastReportContent },
];

function pickAutoTab(state) {
  // Live phase wins — when the orchestrator is mid-stream we want the panel
  // to track the current stage even if older artifacts (plan, findings) are
  // still in state.
  const phase = (state.currentPhase || '').split(':')[0];
  if (phase === 'council') return 'council';
  if (phase === 'review') return 'review';
  if (phase === 'plan') return 'plan';
  if (phase === 'report') return 'report';
  if (phase === 'execute') return 'plan';

  // Phase isn't streaming — fall back to whatever artifacts exist.
  if (state.councilActive) return 'council';
  if (state.lastReportContent) return 'report';
  if (state.findings?.length > 0) return 'review';
  if (state.plan) return 'plan';
  if (state.councilStatements && Object.keys(state.councilStatements).length > 0) return 'council';
  return 'plan';
}

function voteColor(v) {
  if (v === 'approve') return '#22c55e';
  if (v === 'approve_with_changes') return '#eab308';
  if (v === 'reject') return '#ef4444';
  return '#71717a';
}

export function ArtifactPanel() {
  const open = useStore((s) => s.artifactPanelOpen);
  const tab = useStore((s) => s.artifactTab);
  const setArtifactTab = useStore((s) => s.setArtifactTab);
  const toggle = useStore((s) => s.toggleArtifactPanel);

  const reportContent = useStore((s) => s.lastReportContent);
  const reportPath = useStore((s) => s.lastReportPath);

  const planSteps = useStore((s) => s.planSteps);
  const planObj = useStore((s) => s.plan);
  const autoSelectedMode = useStore((s) => s.autoSelectedMode);
  const autoSelectedModeReason = useStore((s) => s.autoSelectedModeReason);
  const codingMode = useStore((s) => s.codingMode);

  const findings = useStore((s) => s.findings);
  const healthScore = useStore((s) => s.healthScore);

  const councilActive = useStore((s) => s.councilActive);
  const councilRound = useStore((s) => s.councilRound);
  const councilMembers = useStore((s) => s.councilMembers);
  const councilSpeaker = useStore((s) => s.councilSpeaker);
  const councilStatements = useStore((s) => s.councilStatements);
  const councilTranscript = useStore((s) => s.councilTranscript);
  const councilSummaries = useStore((s) => s.councilSummaries);
  const councilTradeoffActive = useStore((s) => s.councilTradeoffActive);
  const councilTradeoffDispute = useStore((s) => s.councilTradeoffDispute);
  const councilTradeoff = useStore((s) => s.councilTradeoff);
  const councilVotes = useStore((s) => s.councilVotes);
  const councilVerdict = useStore((s) => s.councilVerdict);
  const councilConvergence = useStore((s) => s.councilConvergence);
  const currentPhase = useStore((s) => s.currentPhase);
  const bypassApprovals = useStore((s) => s.bypassApprovals);

  const state = useStore.getState();
  // In auto/bypass mode, ignore manual tab pins so the panel always follows
  // the live phase. Otherwise honor the user's click.
  const useAuto = tab === 'auto' || bypassApprovals;
  const effectiveTab = useMemo(() => (useAuto ? pickAutoTab(state) : tab),
    [useAuto, tab, currentPhase, councilActive, reportContent, planSteps, findings]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (tab !== 'auto') return;
  }, [tab]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={toggle}
        title="Show artifact panel"
        style={{ position: 'absolute', top: 12, right: 12, zIndex: 5,
          background: 'rgba(20,20,32,0.85)', color: '#a1a1aa',
          border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6,
          padding: '4px 10px', fontSize: 11, cursor: 'pointer', fontFamily: 'monospace' }}
      >
        ‹ artifacts
      </button>
    );
  }

  return (
    <div style={{
      width: 480, minWidth: 380, borderLeft: '1px solid rgba(255,255,255,0.08)',
      background: '#0d0d12', display: 'flex', flexDirection: 'column', minHeight: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        {TAB_DEFS.map((t) => {
          const has = t.hasData(state);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setArtifactTab(t.id)}
              style={{
                background: 'transparent', border: 'none',
                color: effectiveTab === t.id ? '#e4e4e7' : has ? '#a1a1aa' : '#3f3f46',
                fontSize: 12, padding: '10px 14px', cursor: 'pointer', fontFamily: 'monospace',
                borderBottom: effectiveTab === t.id ? '2px solid #6366f1' : '2px solid transparent',
                display: 'flex', alignItems: 'center', gap: 5,
              }}
            >
              {t.label}
              {has && <span style={{ width: 5, height: 5, borderRadius: '50%', background: effectiveTab === t.id ? '#6366f1' : '#22c55e' }} />}
            </button>
          );
        })}
        <button
          type="button"
          onClick={toggle}
          title="Hide panel"
          style={{ marginLeft: 'auto', background: 'transparent', border: 'none', color: '#71717a', fontSize: 14, padding: '8px 12px', cursor: 'pointer' }}
        >
          ›
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
        {effectiveTab === 'report' && (
          reportContent ? (
            <>
              <div style={{ fontSize: 11, color: '#71717a', marginBottom: 8, fontFamily: 'monospace' }}>
                {reportPath || '(unsaved)'}
              </div>
              <Markdown>{reportContent}</Markdown>
            </>
          ) : <Empty hint="No report yet. Run a build/plan/review and the report will stream in here." />
        )}

        {effectiveTab === 'plan' && (
          (planSteps?.length > 0 || planObj || autoSelectedMode) ? (
            <>
              <h3 style={{ marginTop: 0, color: '#e4e4e7' }}>Plan</h3>
              {(autoSelectedMode || codingMode) && (
                <div style={{ padding: 10, marginBottom: 12, background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 6, fontSize: 12 }}>
                  <div><span style={{ color: '#71717a' }}>Coding mode: </span><strong style={{ color: '#a5b4fc' }}>{autoSelectedMode || codingMode}</strong></div>
                  {autoSelectedModeReason && (
                    <div style={{ color: '#a1a1aa', marginTop: 4, fontStyle: 'italic' }}>{autoSelectedModeReason}</div>
                  )}
                </div>
              )}
              {planSteps?.length > 0 ? (
                <ol style={{ paddingLeft: 18 }}>
                  {planSteps.map((s) => (
                    <li key={s.id} style={{ marginBottom: 12, fontSize: 13, color: '#e4e4e7' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {s.action && (
                          <span style={{ fontSize: 10, textTransform: 'uppercase', color: s.action === 'create' ? '#22c55e' : s.action === 'delete' ? '#ef4444' : '#3b82f6', background: 'rgba(255,255,255,0.04)', padding: '1px 5px', borderRadius: 3, letterSpacing: '0.04em' }}>{s.action}</span>
                        )}
                        <span>{s.description}</span>
                      </div>
                      {s.files?.length > 0 && (
                        <div style={{ fontSize: 11, color: '#71717a', marginTop: 2 }}>
                          {s.files.map((f) => <code key={f} style={{ marginRight: 6 }}>{f}</code>)}
                        </div>
                      )}
                      {s.dependencies?.length > 0 && (
                        <div style={{ fontSize: 10, color: '#52525b', marginTop: 2 }}>depends on: {s.dependencies.join(', ')}</div>
                      )}
                    </li>
                  ))}
                </ol>
              ) : <div style={{ color: '#71717a', fontSize: 12 }}>No plan steps yet.</div>}

              {councilVerdict && (
                <div style={{ marginTop: 16, padding: 12, background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 6 }}>
                  <h4 style={{ margin: '0 0 6px 0', fontSize: 12, color: '#a5b4fc' }}>Council directives</h4>
                  <div style={{ fontSize: 12, color: '#e4e4e7' }}>
                    Verdict: <strong>{councilVerdict.result}</strong>
                  </div>
                  {councilVerdict.changes?.length > 0 && (
                    <ul style={{ marginTop: 6, paddingLeft: 18, color: '#d4d4d8', fontSize: 12 }}>
                      {councilVerdict.changes.map((c, i) => <li key={i} style={{ marginBottom: 3 }}>{c}</li>)}
                    </ul>
                  )}
                </div>
              )}

              {councilTranscript?.length > 0 && (
                <PlanCouncilDetail transcript={councilTranscript} />
              )}
            </>
          ) : <Empty hint="No plan yet. Send a message in plan or build mode." />
        )}

        {effectiveTab === 'review' && (
          (findings?.length > 0 || healthScore != null) ? (
            <>
              <h3 style={{ marginTop: 0, color: '#e4e4e7' }}>Review</h3>
              {healthScore != null && (
                <div style={{ marginBottom: 12, fontSize: 13, color: '#a1a1aa' }}>
                  Health score: <strong style={{ color: '#e4e4e7' }}>{healthScore}/100</strong>
                </div>
              )}
              {findings?.map((f, i) => (
                <div key={i} style={{ marginBottom: 10, padding: 10, background: '#141420', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 6 }}>
                  <div style={{ fontSize: 11, color: severityColor(f.severity), textTransform: 'uppercase' }}>{f.severity}</div>
                  <div style={{ fontSize: 13, color: '#e4e4e7', fontWeight: 600, marginTop: 2 }}>{f.title}</div>
                  {f.location && <div style={{ fontSize: 11, color: '#71717a', fontFamily: 'monospace', marginTop: 2 }}>{f.location}</div>}
                  {f.description && <div style={{ fontSize: 12, color: '#d4d4d8', marginTop: 6 }}><Markdown>{f.description}</Markdown></div>}
                  {f.fix && <div style={{ fontSize: 12, color: '#a5b4fc', marginTop: 6 }}><strong>Fix:</strong> {f.fix}</div>}
                </div>
              ))}
            </>
          ) : <Empty hint="No findings yet. Review/audit will populate this." />
        )}

        {effectiveTab === 'council' && (
          (councilMembers?.length > 0) ? (
            <>
              <h3 style={{ marginTop: 0, color: '#e4e4e7' }}>
                Council {councilActive ? `— round ${councilRound}` : '(complete)'}
              </h3>
              {councilConvergence && (
                <div style={{ padding: 8, marginBottom: 10, background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 6, fontSize: 11, color: '#a5b4fc' }}>
                  {councilConvergence.converged ? 'Converged' : 'Debating'}
                  {' · '}{councilConvergence.agreedCount}/{councilConvergence.totalAgents} agreed
                  {councilConvergence.reason ? ` · ${councilConvergence.reason}` : ''}
                </div>
              )}

              <CouncilRounds
                transcript={councilTranscript || []}
                summaries={councilSummaries || {}}
                speaker={councilSpeaker}
                streaming={councilStatements}
                currentRound={councilRound}
                active={councilActive}
              />

              {(councilTradeoffActive || councilTradeoff?.researcher || councilTradeoff?.skeptic || councilTradeoff?.decider) && (
                <TradeoffResolver
                  active={councilTradeoffActive}
                  dispute={councilTradeoffDispute}
                  data={councilTradeoff}
                />
              )}

              {councilVotes?.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <h4 style={{ fontSize: 12, color: '#a1a1aa', margin: '0 0 6px 0' }}>Votes</h4>
                  {councilVotes.map((v, i) => (
                    <div key={i} style={{ fontSize: 12 }}>
                      <span style={{ color: '#71717a' }}>{v.agent}: </span>
                      <span style={{ color: voteColor(v.vote) }}>{v.vote}</span>
                    </div>
                  ))}
                </div>
              )}
              {councilVerdict && (
                <div style={{ marginTop: 14, padding: 10, background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 6 }}>
                  <strong style={{ color: '#e4e4e7' }}>Verdict: {councilVerdict.result}</strong>
                  {councilVerdict.changes?.length > 0 && (
                    <ul style={{ marginTop: 6, paddingLeft: 18, color: '#d4d4d8' }}>
                      {councilVerdict.changes.map((c, i) => <li key={i} style={{ fontSize: 12 }}>{c}</li>)}
                    </ul>
                  )}
                </div>
              )}
            </>
          ) : <Empty hint="No council session. Use /council in chat or council mode." />
        )}
      </div>
    </div>
  );
}

function Empty({ hint }) {
  return <div style={{ color: '#71717a', fontSize: 12, padding: 20, textAlign: 'center' }}>{hint}</div>;
}

// Auto-mode tradeoff resolution panel. Shown after rounds when the council
// converged on a genuine_tradeoff and auto-mode kicked off the 3-agent
// resolver instead of escalating to the user. Cards reveal as each agent
// completes its turn (researcher → skeptic → decider).
function TradeoffResolver({ active, dispute, data }) {
  const { researcher, skeptic, decider } = data || {};
  return (
    <div style={{ marginTop: 16, padding: 12, background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 11, textTransform: 'uppercase', color: '#fcd34d', letterSpacing: 1, fontWeight: 600 }}>
          Auto-mode tradeoff resolver
        </span>
        {active && <span style={{ fontSize: 10, color: '#fcd34d', fontStyle: 'italic' }}>(running)</span>}
      </div>
      {dispute && (
        <div style={{ fontSize: 12, color: '#fde68a', marginBottom: 10, fontStyle: 'italic' }}>
          Dispute: {dispute}
        </div>
      )}

      <TradeoffCard label="Researcher" tone="#60a5fa" data={researcher} render={(d) => (
        <>
          {d.summary && <div style={{ marginBottom: 6 }}>{d.summary}</div>}
          {d.positionA && <EvidenceList title={`Position A — ${d.positionA.name || 'A'}`} list={d.positionA.evidence} />}
          {d.positionB && <EvidenceList title={`Position B — ${d.positionB.name || 'B'}`} list={d.positionB.evidence} />}
          {d.knownUnknowns?.length > 0 && (
            <div style={{ fontSize: 11, color: '#a1a1aa', marginTop: 6 }}>
              Known unknowns: {d.knownUnknowns.join('; ')}
            </div>
          )}
        </>
      )} />

      <TradeoffCard label="Skeptic" tone="#ef4444" data={skeptic} render={(d) => (
        <>
          <ConcernList title="Against position A" list={d.againstPositionA} />
          <ConcernList title="Against position B" list={d.againstPositionB} />
          {d.researcherCritique && (
            <div style={{ fontSize: 11, color: '#fda4af', marginTop: 6, fontStyle: 'italic' }}>
              Critique of researcher: {d.researcherCritique}
            </div>
          )}
          {d.leastBadPath && (
            <div style={{ fontSize: 11, color: '#fde68a', marginTop: 4 }}>
              Least-bad path: <strong>{d.leastBadPath}</strong>
            </div>
          )}
        </>
      )} />

      <TradeoffCard label="Decider" tone="#22c55e" data={decider} render={(d) => (
        <>
          <div style={{ fontSize: 13, color: '#e4e4e7', marginBottom: 6 }}>
            Chosen: <strong style={{ color: '#86efac' }}>{d.label || d.chosen}</strong>
            {typeof d.confidence === 'number' && (
              <span style={{ marginLeft: 8, fontSize: 11, color: '#a1a1aa' }}>
                confidence {(d.confidence * 100).toFixed(0)}%
              </span>
            )}
          </div>
          {d.reasoning && <div style={{ fontSize: 12, color: '#d4d4d8', marginBottom: 6 }}>{d.reasoning}</div>}
          {d.synthesisPlan && (
            <div style={{ fontSize: 12, color: '#d4d4d8', marginBottom: 6 }}>
              <strong>Synthesis plan:</strong> {d.synthesisPlan}
            </div>
          )}
          {d.tripwire && (
            <div style={{ fontSize: 11, color: '#fbbf24', marginTop: 6, padding: 6, background: 'rgba(251,191,36,0.06)', borderRadius: 4 }}>
              <strong>Tripwire:</strong> {d.tripwire}
            </div>
          )}
        </>
      )} />
    </div>
  );
}

function TradeoffCard({ label, tone, data, render }) {
  if (!data) {
    return (
      <div style={{ marginTop: 8, padding: 8, background: '#141420', border: '1px solid rgba(255,255,255,0.04)', borderRadius: 6, fontSize: 12, color: '#71717a' }}>
        <span style={{ fontSize: 10, textTransform: 'uppercase', color: tone, letterSpacing: 1 }}>{label}</span>
        <span style={{ marginLeft: 8, fontStyle: 'italic' }}>waiting…</span>
      </div>
    );
  }
  return (
    <div style={{ marginTop: 8, padding: 10, background: '#141420', border: `1px solid ${tone}33`, borderRadius: 6 }}>
      <div style={{ fontSize: 10, textTransform: 'uppercase', color: tone, letterSpacing: 1, marginBottom: 6 }}>{label}</div>
      {render(data)}
    </div>
  );
}

function EvidenceList({ title, list }) {
  if (!list?.length) return null;
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ fontSize: 11, color: '#a1a1aa', marginBottom: 2 }}>{title}</div>
      <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: '#d4d4d8' }}>
        {list.map((e, i) => (
          <li key={i} style={{ marginBottom: 2 }}>
            {e.claim} <span style={{ color: weightColor(e.weight) }}>({e.weight || 'unknown'})</span>
            {e.source && <div style={{ fontSize: 10, color: '#71717a', fontFamily: 'monospace' }}>{e.source}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ConcernList({ title, list }) {
  if (!list?.length) return null;
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ fontSize: 11, color: '#a1a1aa', marginBottom: 2 }}>{title}</div>
      <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: '#d4d4d8' }}>
        {list.map((c, i) => (
          <li key={i} style={{ marginBottom: 2 }}>
            <span style={{ color: severityColor(c.severity) }}>[{c.severity || 'minor'}]</span> {c.concern}
            {c.scenario && <div style={{ fontSize: 11, color: '#a1a1aa', fontStyle: 'italic' }}>{c.scenario}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function weightColor(w) {
  switch (w) {
    case 'strong': return '#22c55e';
    case 'moderate': return '#eab308';
    case 'weak': return '#71717a';
    default: return '#71717a';
  }
}

function positionColor(position) {
  switch (position) {
    case 'for': return '#22c55e';
    case 'against': return '#ef4444';
    case 'genuine_tradeoff': return '#eab308';
    case 'neutral': return '#71717a';
    default: return '#a1a1aa';
  }
}

// Round-by-round transcript. Groups completed statements by round number.
// The current round (if still streaming) merges in live tokens for the
// active speaker so the user sees text appear as agents reply.
function CouncilRounds({ transcript, summaries, speaker, streaming, currentRound, active }) {
  const rounds = new Map();
  for (const entry of transcript) {
    if (!rounds.has(entry.round)) rounds.set(entry.round, []);
    rounds.get(entry.round).push(entry);
  }
  // Synthesize a current-round entry for the live speaker if we have streaming
  // text that isn't yet in the transcript (turn hasn't completed).
  if (active && speaker && streaming?.[speaker]) {
    const r = currentRound || Math.max(0, ...rounds.keys()) + 1;
    const already = (rounds.get(r) || []).some((e) => e.agent === speaker);
    if (!already) {
      if (!rounds.has(r)) rounds.set(r, []);
      rounds.get(r).push({ round: r, agent: speaker, content: streaming[speaker], position: null, streaming: true });
    }
  }
  const sorted = [...rounds.keys()].sort((a, b) => a - b);
  if (sorted.length === 0) {
    return <div style={{ color: '#71717a', fontSize: 12, fontStyle: 'italic', padding: '8px 0' }}>Waiting for first round…</div>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {sorted.map((round) => (
        <div key={round}>
          <div style={{ fontSize: 11, textTransform: 'uppercase', color: '#a5b4fc', letterSpacing: 1, marginBottom: 6 }}>
            Round {round}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(rounds.get(round) || []).map((entry, i) => (
              <div key={`${entry.agent}-${i}`} style={{
                background: '#141420',
                border: '1px solid ' + (entry.streaming ? '#6366f1' : 'rgba(255,255,255,0.06)'),
                borderRadius: 6,
                padding: 10,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 10, textTransform: 'uppercase', color: '#71717a', letterSpacing: 1 }}>{entry.agent}</span>
                  {(() => {
                    const pos = typeof entry.position === 'string'
                      ? entry.position
                      : entry.position?.position;
                    return pos ? (
                      <span style={{ fontSize: 10, color: positionColor(pos), textTransform: 'uppercase' }}>· {pos}</span>
                    ) : null;
                  })()}
                  {entry.streaming && (
                    <span style={{ fontSize: 10, color: '#6366f1', fontStyle: 'italic' }}>· streaming</span>
                  )}
                </div>
                <div style={{ marginTop: 4, fontSize: 12, color: '#e4e4e7' }}>
                  {(() => {
                    const c = typeof entry.content === 'string'
                      ? entry.content
                      : (entry.content == null ? '' : JSON.stringify(entry.content).slice(0, 500));
                    return c
                      ? <Markdown>{c}</Markdown>
                      : <span style={{ color: '#71717a', fontStyle: 'italic' }}>(no statement)</span>;
                  })()}
                </div>
              </div>
            ))}
          </div>
          {summaries[round] && (
            <div style={{ marginTop: 6, padding: 8, background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 6, fontSize: 11, color: '#fde68a' }}>
              <strong style={{ color: '#fcd34d' }}>Round {round} summary:</strong> {summaries[round]}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function PlanCouncilDetail({ transcript }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 12 }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        style={{ background: 'transparent', border: 'none', color: '#a5b4fc', fontSize: 11, cursor: 'pointer', padding: 0, fontFamily: 'monospace' }}
      >
        {open ? '▼' : '▶'} Council discussion ({transcript.length} statements)
      </button>
      {open && (
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {transcript.map((entry, i) => {
            const pos = typeof entry.position === 'string' ? entry.position : entry.position?.position;
            const content = typeof entry.content === 'string' ? entry.content : (entry.content == null ? '' : JSON.stringify(entry.content).slice(0, 500));
            return (
              <div key={i} style={{ padding: 8, background: '#141420', border: '1px solid rgba(255,255,255,0.04)', borderRadius: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 10, textTransform: 'uppercase', color: '#71717a', letterSpacing: 1 }}>{entry.agent}</span>
                  {pos && <span style={{ fontSize: 10, color: positionColor(pos), textTransform: 'uppercase' }}>· {pos}</span>}
                  <span style={{ fontSize: 10, color: '#52525b' }}>R{entry.round}</span>
                </div>
                {content && (
                  <div style={{ marginTop: 4, fontSize: 11, color: '#d4d4d8', lineHeight: 1.5 }}>
                    <Markdown>{content}</Markdown>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function severityColor(s) {
  switch (s) {
    case 'critical': return '#ef4444';
    case 'important': return '#f97316';
    case 'minor': return '#3b82f6';
    case 'nit': return '#71717a';
    default: return '#a1a1aa';
  }
}
