// Convergence detection for multi-agent debates.
//
// A debate has converged when one of these holds:
//   - unanimous:        every agent shares the same position
//   - genuine_tradeoff: every agent agrees the trade-off is genuine and the
//                       user must decide
//   - stale:            two consecutive rounds produced no new evidence and
//                       no position changes (agents are repeating themselves)
//
// Until convergence (or a hard cap), the debate keeps running. Each round
// after the first scopes its scope down to the agents who still disagree.
//
// Agent outputs in a debate round should ideally provide:
//   { position: 'for'|'against'|'neutral'|'genuine_tradeoff',
//     confidence: 0.0-1.0,
//     keyPoints: string[],
//     newEvidence: string[],
//     concessions: string[],
//     remainingDisagreement: string|null }
//
// For backward compatibility with templates that still emit findings + vote,
// extractPosition() maps the legacy shape into the new format.

export const POSITIONS = ['for', 'against', 'neutral', 'genuine_tradeoff'];

export function extractPosition(parsed) {
  // Direct format wins.
  if (parsed && typeof parsed === 'object' && typeof parsed.position === 'string' && POSITIONS.includes(parsed.position)) {
    return {
      position: parsed.position,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
      keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
      newEvidence: Array.isArray(parsed.newEvidence) ? parsed.newEvidence : [],
      concessions: Array.isArray(parsed.concessions) ? parsed.concessions : [],
      remainingDisagreement: parsed.remainingDisagreement || null,
    };
  }
  // Legacy: derive position from vote field.
  if (parsed && typeof parsed === 'object' && typeof parsed.vote === 'string') {
    const v = parsed.vote.toLowerCase();
    if (v === 'reject') return { position: 'against', confidence: 0.7, keyPoints: [], newEvidence: [], concessions: [], remainingDisagreement: null };
    if (v === 'abstain') return { position: 'neutral', confidence: 0.5, keyPoints: [], newEvidence: [], concessions: [], remainingDisagreement: null };
    if (v === 'approve' || v === 'approve_with_changes') return { position: 'for', confidence: 0.7, keyPoints: [], newEvidence: [], concessions: [], remainingDisagreement: null };
  }
  // Legacy: derive position from findings severities.
  if (parsed && Array.isArray(parsed.findings)) {
    const hasCritical = parsed.findings.some((f) => f?.severity === 'critical');
    const hasImportant = parsed.findings.some((f) => f?.severity === 'important');
    const findingTitles = parsed.findings.map((f) => f?.title).filter(Boolean);
    return {
      position: hasCritical ? 'against' : hasImportant ? 'neutral' : 'for',
      confidence: 0.6,
      keyPoints: findingTitles,
      newEvidence: findingTitles, // proxy: each finding is "new evidence" until we know better
      concessions: [],
      remainingDisagreement: null,
    };
  }
  return { position: 'neutral', confidence: 0.3, keyPoints: [], newEvidence: [], concessions: [], remainingDisagreement: null };
}

// Inputs are arrays of { agent, position: <extracted shape> } in deterministic order.
// Returns { converged: bool, reason?: 'unanimous'|'genuine_tradeoff'|'stale',
//           agreedCount, totalAgents, dissenters, remainingDispute }.
export function checkConsensus(currentRound, previousRound = null) {
  const total = currentRound.length;
  if (total === 0) return { converged: false, agreedCount: 0, totalAgents: 0, dissenters: [], remainingDispute: null };

  const positions = currentRound.map((o) => o.position?.position);
  const first = positions[0];
  const allAgree = positions.every((p) => p === first);

  // genuine_tradeoff is its own reason — check before generic unanimous so the
  // verdict tells the caller "escalate to user" rather than "we agreed".
  if (allAgree && first === 'genuine_tradeoff') {
    return {
      converged: true,
      reason: 'genuine_tradeoff',
      agreedCount: total,
      totalAgents: total,
      dissenters: [],
      remainingDispute: 'All agents agree this is a genuine trade-off — escalate to user.',
    };
  }
  if (allAgree && first !== 'neutral') {
    return {
      converged: true,
      reason: 'unanimous',
      agreedCount: total,
      totalAgents: total,
      dissenters: [],
      remainingDispute: null,
      finalPosition: first,
    };
  }

  // Stale check: same positions AND every newEvidence item this round was
  // already seen in the previous round (no truly new claims). Length-only
  // comparison would false-trigger when agents add 1 new piece of evidence
  // per round but maintain the same evidence-count.
  if (previousRound && previousRound.length === currentRound.length) {
    const prevPositions = previousRound.map((o) => o.position?.position);
    const positionsUnchanged = positions.every((p, i) => p === prevPositions[i]);
    const noNewEvidence = currentRound.every((o, i) => {
      const prevList = previousRound[i]?.position?.newEvidence || [];
      const curList = o.position?.newEvidence || [];
      // Every current evidence item was already in the prior round → no new
      // claims. (Empty current list also counts as "no new".)
      return curList.every((item) => prevList.includes(item));
    });
    if (positionsUnchanged && noNewEvidence) {
      const counts = countPositions(positions);
      const majority = topPosition(counts);
      return {
        converged: true,
        reason: 'stale',
        agreedCount: counts[majority] || 0,
        totalAgents: total,
        dissenters: currentRound.filter((o) => o.position?.position !== majority).map((o) => o.agent),
        remainingDispute: aggregateRemainingDispute(currentRound),
      };
    }
  }

  // Not converged yet. Report the dispute.
  const counts = countPositions(positions);
  const majority = topPosition(counts);
  return {
    converged: false,
    agreedCount: counts[majority] || 0,
    totalAgents: total,
    dissenters: currentRound.filter((o) => o.position?.position !== majority).map((o) => o.agent),
    remainingDispute: aggregateRemainingDispute(currentRound),
  };
}

// Identify which agents should speak in the next round: dissenters + anyone
// who still has a remainingDisagreement. Conceded agents stay silent.
export function nextRoundSpeakers(currentRound) {
  const speakers = new Set();
  const positions = currentRound.map((o) => o.position?.position);
  const counts = countPositions(positions);
  const majority = topPosition(counts);
  for (const o of currentRound) {
    if (o.position?.position !== majority) speakers.add(o.agent);
    if (o.position?.remainingDisagreement) speakers.add(o.agent);
  }
  // Always keep at least one agent from the majority side too — the dissenter
  // needs someone to argue against.
  if (speakers.size > 0) {
    const majorityAgent = currentRound.find((o) => o.position?.position === majority);
    if (majorityAgent) speakers.add(majorityAgent.agent);
  }
  return [...speakers];
}

function countPositions(positions) {
  const counts = {};
  for (const p of positions) counts[p] = (counts[p] || 0) + 1;
  return counts;
}

function topPosition(counts) {
  let top = null;
  let topCount = -1;
  for (const [p, c] of Object.entries(counts)) {
    if (c > topCount) { top = p; topCount = c; }
  }
  return top;
}

function aggregateRemainingDispute(currentRound) {
  const disputes = currentRound
    .map((o) => o.position?.remainingDisagreement)
    .filter(Boolean);
  if (disputes.length === 0) {
    const counts = countPositions(currentRound.map((o) => o.position?.position));
    const summary = Object.entries(counts).map(([p, c]) => `${c} ${p}`).join(', ');
    return `Positions: ${summary}`;
  }
  return disputes.join(' | ');
}
