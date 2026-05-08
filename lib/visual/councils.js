// Visual-testing councils. We don't reuse the generic Council class because
// the verdicts here aren't "approve / approve_with_changes / reject" — they
// are decision-specific (run/skip, fix/defer/dismiss, pass/fail/defer). We
// still iterate until consensus + 20-round hard cap, using checkConsensus
// from @openforge/agents for stale/unanimous/genuine_tradeoff detection.
import { checkConsensus, extractPosition } from '@openforge/agents';
import { instantiateAgent } from '../agents/registry.js';

const HARD_CAP_ROUNDS = 20;

function emitNoop() {}

// Run a debate loop. Each agent emits a JSON object with at minimum a
// `position` and `decision` (or `verdicts`) field. We narrow speakers to
// dissenters once round 1 is done, but always keep at least one agent from
// each side so debate can continue.
async function debate({
  agents,
  artifact,
  task,
  sessionId,
  config,
  projectRoot,
  emit = emitNoop,
  maxRounds = HARD_CAP_ROUNDS,
  staleThreshold = 2,
  councilLabel,
}) {
  const lastParsed = {};
  let speakers = [...agents];
  let priorSummary = '';
  let previousExtracted = null;
  let staleCount = 0;
  let convergence = null;
  const transcript = [];

  emit({ type: 'visual_council_start', label: councilLabel, members: agents });

  for (let round = 1; round <= maxRounds; round++) {
    emit({ type: 'visual_council_round', label: councilLabel, round });
    const results = {};
    for (const name of speakers) {
      const agent = instantiateAgent(name, config?.llm || {}, { projectRoot });
      const ctx = priorSummary
        ? `<artifact>\n${artifact}\n</artifact>\n\n<prior_round_summary>\n${priorSummary}\n</prior_round_summary>`
        : `<artifact>\n${artifact}\n</artifact>`;
      const r = await agent.run({ context: ctx, task, sessionId });
      results[name] = r.parsed ?? null;
      lastParsed[name] = r.parsed ?? null;
      emit({ type: 'visual_council_speaker', label: councilLabel, agent: name, round });
    }
    transcript.push({ round, speakers: [...speakers], results });

    // Build the position view across ALL agents (silent agents reuse last).
    const allExtracted = agents.map((name) => ({
      agent: name,
      position: extractPosition(lastParsed[name]),
    }));

    const consensus = checkConsensus(allExtracted, previousExtracted);
    emit({
      type: 'visual_council_convergence',
      label: councilLabel,
      round,
      converged: consensus.converged,
      reason: consensus.reason,
      agreedCount: consensus.agreedCount,
      totalAgents: consensus.totalAgents,
    });
    if (consensus.converged) {
      convergence = consensus;
      break;
    }

    // Stale tracking: same logic as Council — content-based newEvidence check.
    let noNew = true;
    if (previousExtracted) {
      noNew = allExtracted.every((o, i) => {
        const prev = previousExtracted[i]?.position?.newEvidence || [];
        const cur = o.position?.newEvidence || [];
        return cur.every((item) => prev.includes(item));
      });
    }
    const positionsUnchanged =
      previousExtracted &&
      allExtracted.every(
        (o, i) => o.position?.position === previousExtracted[i]?.position?.position,
      );
    if (noNew && positionsUnchanged) staleCount++;
    else staleCount = 0;
    if (staleCount >= staleThreshold) {
      convergence = { ...consensus, converged: true, reason: 'stale' };
      emit({
        type: 'visual_council_convergence',
        label: councilLabel,
        round,
        converged: true,
        reason: 'stale',
      });
      break;
    }

    previousExtracted = allExtracted;
    priorSummary = `Round ${round} positions: ${allExtracted
      .map((o) => `${o.agent}=${o.position?.position}`)
      .join(', ')}`;
    // Narrow to dissenters + one majority agent.
    const dissenters = consensus.dissenters || [];
    if (dissenters.length > 0 && dissenters.length < agents.length) {
      const majority = agents.find((a) => !dissenters.includes(a));
      speakers = [...new Set([...dissenters, majority].filter(Boolean))];
    } else {
      speakers = [...agents];
    }
  }

  if (!convergence) {
    convergence = {
      converged: false,
      reason: 'hard_cap',
      agreedCount: 0,
      totalAgents: agents.length,
      dissenters: agents,
      remainingDispute: `Hard cap of ${maxRounds} rounds reached without consensus.`,
    };
  }

  return { lastParsed, convergence, transcript };
}

function asString(x) {
  return typeof x === 'string' ? x.toLowerCase() : '';
}

// Council 1: Two-agent yes/no over the session's diff summary. Returns
// { runVisualTesting, reason, convergence }.
export async function runShouldWeRunCouncil({
  filesChanged,
  taskSummary,
  sessionId,
  config,
  projectRoot,
  emit,
}) {
  const artifact = [
    'Files changed this session:',
    (filesChanged || []).join('\n') || '(none)',
    '',
    'Session summary:',
    taskSummary || '(no summary provided)',
  ].join('\n');

  const task =
    'Did these file changes affect anything visual (UI components, pages, styles, layouts, themes, CSS, public assets)? Output `decision` as "run" or "skip" with one-sentence `reason`.';

  const { lastParsed, convergence, transcript } = await debate({
    agents: ['advocate', 'pragmatist'],
    artifact,
    task,
    sessionId,
    config,
    projectRoot,
    emit,
    councilLabel: 'should_we_run',
  });

  // Aggregate: take the majority vote on `decision` ("run" vs "skip").
  // Falls back to advocate's vote if pragmatist abstains, otherwise default
  // to "run" because skipping work that should have run is the worse error.
  let runs = 0;
  let skips = 0;
  let firstReason = null;
  for (const name of ['advocate', 'pragmatist']) {
    const p = lastParsed[name];
    const d = asString(p?.decision);
    if (d === 'run') runs++;
    else if (d === 'skip') skips++;
    if (!firstReason && p?.reason) firstReason = p.reason;
  }
  const runVisualTesting = runs >= skips;
  const reason = firstReason || (runVisualTesting ? 'Council voted to run.' : 'Council voted to skip.');

  return { runVisualTesting, reason, convergence, transcript };
}

// Council 2: Five-agent verdict on raw vision-model findings. Returns
// { findings: [{ ...orig, verdict }], debateLog, convergence }.
export async function runFindingsTriageCouncil({
  rawFindings,
  sessionId,
  config,
  projectRoot,
  emit,
  agents = ['advocate', 'attacker', 'ux-reviewer', 'accessibility', 'pragmatist'],
}) {
  if (!rawFindings || rawFindings.length === 0) {
    return { findings: [], debateLog: '', convergence: null, skipped: true };
  }

  const findingsSummary = rawFindings
    .map(
      (r, i) =>
        `Finding #${i + 1} — Page "${r.page}":\n${r.analysis || r.description || ''}`,
    )
    .join('\n\n');

  const task =
    'Review these visual-testing findings. For each, return a verdict: "fix" (real, user-impacting), "defer" (cosmetic, ship and patch later), or "dismiss" (vision model misread). Output `verdicts` as an object map keyed by finding index ("1","2",...).';

  const { lastParsed, convergence, transcript } = await debate({
    agents,
    artifact: findingsSummary,
    task,
    sessionId,
    config,
    projectRoot,
    emit,
    councilLabel: 'findings_triage',
  });

  // Aggregate per-finding verdict via majority across agents. Ties resolve
  // toward "fix" (safer) > "defer" > "dismiss".
  const verdictRank = { fix: 3, defer: 2, dismiss: 1 };
  const out = rawFindings.map((finding, i) => {
    const key = String(i + 1);
    const counts = { fix: 0, defer: 0, dismiss: 0 };
    for (const name of agents) {
      const v = asString(lastParsed[name]?.verdicts?.[key] || lastParsed[name]?.decision);
      if (counts[v] != null) counts[v]++;
    }
    let chosen = 'fix';
    let bestScore = -1;
    for (const v of ['fix', 'defer', 'dismiss']) {
      const score = counts[v];
      if (score > bestScore || (score === bestScore && verdictRank[v] > verdictRank[chosen])) {
        chosen = v;
        bestScore = score;
      }
    }
    return { ...finding, verdict: chosen };
  });

  const debateLog = transcript
    .map(
      (r) =>
        `Round ${r.round}: ${r.speakers.join(', ')} — verdicts: ${out
          .map((f) => `#${rawFindings.indexOf(f) + 1}=${f.verdict}`)
          .join(', ')}`,
    )
    .join('\n');

  return { findings: out, debateLog, convergence };
}

// Council 3: Per-page pass/fail/defer after fix attempts. Same five agents.
// `pages` is an array of { page, before, after } objects.
export async function runPostFixCouncil({
  pageReports,
  sessionId,
  config,
  projectRoot,
  emit,
  agents = ['advocate', 'attacker', 'ux-reviewer', 'accessibility', 'pragmatist'],
}) {
  if (!pageReports || pageReports.length === 0) {
    return { findings: [], debateLog: '', convergence: null, skipped: true };
  }

  const summary = pageReports
    .map(
      (r, i) =>
        `Page #${i + 1} "${r.page}"\nBEFORE:\n${r.before || ''}\n\nAFTER:\n${r.after || ''}`,
    )
    .join('\n\n---\n\n');

  const task =
    'After fix attempts, decide per-page: "pass" (looks good now), "fail" (still broken), or "defer" (good enough to ship). Output `verdicts` as an object map keyed by page index ("1","2",...).';

  const { lastParsed, convergence, transcript } = await debate({
    agents,
    artifact: summary,
    task,
    sessionId,
    config,
    projectRoot,
    emit,
    councilLabel: 'post_fix',
  });

  const verdictRank = { fail: 3, defer: 2, pass: 1 };
  const out = pageReports.map((report, i) => {
    const key = String(i + 1);
    const counts = { pass: 0, fail: 0, defer: 0 };
    for (const name of agents) {
      const v = asString(lastParsed[name]?.verdicts?.[key] || lastParsed[name]?.decision);
      if (counts[v] != null) counts[v]++;
    }
    let chosen = 'pass';
    let bestScore = -1;
    for (const v of ['pass', 'defer', 'fail']) {
      const score = counts[v];
      if (score > bestScore || (score === bestScore && verdictRank[v] > verdictRank[chosen])) {
        chosen = v;
        bestScore = score;
      }
    }
    return { ...report, verdict: chosen };
  });

  const debateLog = transcript
    .map((r) => `Round ${r.round}: ${r.speakers.join(', ')}`)
    .join('\n');
  return { findings: out, debateLog, convergence };
}
