import { Agent } from './agent.js';
import { getClient } from './llm.js';
import { agenticLoop } from './agentic-loop.js';
import { mechanicalCompact } from './compact-messages.js';
import { createLogger } from './log.js';
import { checkConsensus, extractPosition, nextRoundSpeakers } from './consensus.js';
import { extractJSON, getSchema } from './validator.js';
import { MonitoredOperation, getRegistry } from './monitor.js';
import { COUNCIL } from '../constants/index.js';

const log = createLogger('council');
const noop = () => {};

const NON_VOTING_ROLES = new Set(COUNCIL.NON_VOTING_ROLES);

const HARD_CAP_ROUNDS = COUNCIL.HARD_CAP_ROUNDS;
const DEFAULT_STALE_THRESHOLD = COUNCIL.DEFAULT_STALE_THRESHOLD;
const DEFAULT_TIMEOUT = COUNCIL.DEFAULT_TIMEOUT_MS;
const DEFAULT_STALL_MS = COUNCIL.DEFAULT_STALL_MS;

function defaultLoadAgent(config, projectRoot) {
  return (name) => new Agent(name, config?.llm || config || {}, { projectRoot });
}

function deriveVote(parsed, fallback = 'approve') {
  if (!parsed) return fallback;
  if (typeof parsed.vote === 'string') {
    const v = parsed.vote.toLowerCase();
    if (['approve', 'approve_with_changes', 'reject', 'abstain'].includes(v)) return v;
  }
  if (parsed && typeof parsed.position === 'string') {
    if (parsed.position === 'for') return 'approve_with_changes';
    if (parsed.position === 'against') return 'reject';
    if (parsed.position === 'neutral') return 'approve';
    if (parsed.position === 'genuine_tradeoff') return 'abstain';
  }
  const findings = Array.isArray(parsed.findings) ? parsed.findings : [];
  const hasCritical = findings.some((f) => f?.severity === 'critical');
  const hasImportant = findings.some((f) => f?.severity === 'important');
  if (hasCritical || hasImportant) return 'approve_with_changes';
  return 'approve';
}

function safeLower(name) {
  return String(name || '').toLowerCase();
}

function formatStatement(parsed, fallback) {
  if (!parsed) return fallback || '';
  if (typeof parsed === 'string') return parsed;
  const lines = [];
  if (parsed.summary) lines.push(parsed.summary);
  if (Array.isArray(parsed.findings) && parsed.findings.length > 0) {
    for (const f of parsed.findings) {
      const sev = f.severity ? `**[${f.severity}]** ` : '';
      const loc = f.location ? ` (\`${f.location}\`)` : '';
      lines.push(`- ${sev}${f.title || f.description || 'Finding'}${loc}`);
      if (f.fix) lines.push(`  - Fix: ${f.fix}`);
    }
  }
  if (Array.isArray(parsed.challenges) && parsed.challenges.length > 0) {
    lines.push(...parsed.challenges.map((c) => `- ${typeof c === 'string' ? c : c.title || JSON.stringify(c)}`));
  }
  if (lines.length === 0) return fallback || JSON.stringify(parsed).slice(0, 500);
  return lines.join('\n');
}

export class Council {
  constructor({
    agents,
    artifact,
    task,
    config,
    projectRoot,
    sessionId,
    maxRounds = HARD_CAP_ROUNDS,
    staleThreshold,
    mode = 'interactive',
    loadAgent,
    emit,
    tools = null,
    executeTool = null,
  }) {
    if (!Array.isArray(agents) || agents.length < 2) {
      throw new Error('Council requires an array of at least 2 agent names');
    }
    if (!sessionId) throw new Error('Council requires a sessionId');

    this.agentNames = agents.map(String);
    this.artifact = artifact || '';
    this.task = task || 'Review the artifact below.';
    this.config = config || {};
    this.projectRoot = projectRoot;
    this.sessionId = sessionId;
    this.maxRounds = Math.max(1, Math.min(HARD_CAP_ROUNDS, maxRounds || HARD_CAP_ROUNDS));
    this.staleThreshold = Math.max(1, staleThreshold ?? config?.council?.stale_threshold ?? DEFAULT_STALE_THRESHOLD);
    this.mode = mode;
    this.loadAgent = loadAgent || defaultLoadAgent(config, projectRoot);
    this.emit = typeof emit === 'function' ? emit : noop;
    this.tools = tools;
    this.executeTool = executeTool;
    this.transcript = { rounds: [], nitpicker: null, votes: [], summary: null, convergence: null };
    this.findingsByAgent = {};
    this.lastParsedByAgent = {};
  }

  votingAgents() {
    return this.agentNames.filter((n) => !NON_VOTING_ROLES.has(safeLower(n)));
  }

  async run() {
    const op = new MonitoredOperation(`council: ${this.task.slice(0, 50)}`, {
      timeout: this.config?.council?.timeout || DEFAULT_TIMEOUT,
      stallThreshold: this.config?.council?.stall_threshold_ms ?? DEFAULT_STALL_MS,
      metadata: { sessionId: this.sessionId, members: this.agentNames },
      onProgress: (detail, elapsed) => {
        this.emit({ type: 'council_progress', round: detail?.round, totalRounds: this.maxRounds, elapsed });
      },
      onStall: (ms) => {
        this.emit({ type: 'council_stall', silent_for: ms,
          hint: 'Council debate may be stuck' });
      },
    });
    const registry = getRegistry();
    registry.register(op);

    try {
      return await op.run((monitor) => this._runWithMonitor(monitor));
    } finally {
      registry.complete(op);
    }
  }

  async _runWithMonitor(monitor) {
    this._monitor = monitor;
    this.emit({ type: 'council_start', members: this.agentNames });
    const allVoters = this.votingAgents();
    const debate = await this._runDebateLoop(allVoters);
    let convergence = debate.convergence;

    if (convergence?.reason === 'genuine_tradeoff' && this.mode === 'auto') {
      const resolution = await this._resolveTradeoff(convergence, debate.previousExtracted);
      if (resolution) {
        this.transcript.tradeoffResolution = resolution;
        convergence = {
          ...convergence,
          converged: true,
          reason: 'auto_resolved_tradeoff',
          remainingDispute: `Auto-resolved: ${resolution.decider?.label || resolution.decider?.chosen || 'see resolution'}`,
        };
        this._emitConvergence(this.transcript.rounds.length, convergence);
      }
    }

    if (!convergence) convergence = this._synthesizeHardCap(debate.previousExtracted, allVoters);

    if (this.agentNames.some((n) => safeLower(n) === 'nitpicker')) {
      await this._runNitpicker();
    }

    const votes = this._collectVotes(allVoters);
    for (const v of votes) this.emit({ type: 'council_vote', agent: v.agent, vote: v.vote });
    this.transcript.votes = votes;
    this.transcript.convergence = convergence;

    const verdict = this._tally(votes, convergence);
    this.emit({ type: 'council_verdict', ...verdict });
    return { ...verdict, transcript: this.transcript, convergence };
  }

  async _runDebateLoop(allVoters) {
    let speakers = allVoters;
    let priorSummary = '';
    let previousExtracted = null;
    let staleCount = 0;

    for (let round = 1; round <= this.maxRounds; round++) {
      this.emit({ type: 'council_round', round });
      if (this._monitor) this._monitor.reportProgress({ round });
      const results = {};
      for (const name of speakers) {
        await this._runAgentTurn({ name, round, priorSummary, results });
      }
      this.transcript.rounds.push({ round, speakers: [...speakers], results });

      const currentExtracted = allVoters.map((name) => {
        const parsedNow = results[name] ?? this.lastParsedByAgent[name];
        return { agent: name, position: extractPosition(parsedNow) };
      });

      const consensus = checkConsensus(currentExtracted, previousExtracted);
      this._emitConvergence(round, consensus);
      if (consensus.converged) return { convergence: consensus, previousExtracted };

      staleCount = this._updateStaleCount(currentExtracted, previousExtracted, staleCount);
      if (staleCount >= this.staleThreshold) {
        const stale = { ...consensus, converged: true, reason: 'stale' };
        this._emitConvergence(round, stale);
        return { convergence: stale, previousExtracted: currentExtracted };
      }

      previousExtracted = currentExtracted;
      priorSummary = await this._summarizeRound(this.transcript.rounds[round - 1]);
      speakers = nextRoundSpeakers(currentExtracted);
      if (speakers.length === 0) speakers = allVoters;
    }
    return { convergence: null, previousExtracted };
  }

  _emitConvergence(round, c) {
    this.emit({
      type: 'council_convergence',
      round,
      converged: c.converged,
      reason: c.reason || null,
      agreedCount: c.agreedCount,
      totalAgents: c.totalAgents,
      dissenters: c.dissenters,
      remainingDispute: c.remainingDispute,
    });
  }

  _updateStaleCount(currentExtracted, previousExtracted, staleCount) {
    if (!previousExtracted) return 0;
    const noNew = currentExtracted.every((o, i) => {
      const prevList = previousExtracted[i]?.position?.newEvidence || [];
      const curList = o.position?.newEvidence || [];
      return curList.every((item) => prevList.includes(item));
    });
    const positionsUnchanged = currentExtracted.every(
      (o, i) => o.position?.position === previousExtracted[i]?.position?.position,
    );
    return (noNew && positionsUnchanged) ? staleCount + 1 : 0;
  }

  _synthesizeHardCap(previousExtracted, allVoters) {
    const final = previousExtracted || allVoters.map((n) => ({
      agent: n,
      position: extractPosition(this.lastParsedByAgent[n]),
    }));
    const convergence = {
      converged: false,
      reason: 'hard_cap',
      agreedCount: 0,
      totalAgents: final.length,
      dissenters: final.map((o) => o.agent),
      remainingDispute: `Hard cap of ${this.maxRounds} rounds reached without consensus.`,
    };
    this.emit({ type: 'council_convergence', round: this.maxRounds, ...convergence });
    return convergence;
  }

  _collectVotes(allVoters) {
    return allVoters.map((n) => {
      const lastResult = this.lastParsedByAgent[n];
      const findings = this.findingsByAgent[n] || [];
      const sample = lastResult && typeof lastResult === 'object' && (lastResult.vote || lastResult.position)
        ? lastResult
        : { findings };
      return { agent: n, vote: deriveVote(sample) };
    });
  }

  async _runAgentTurn({ name, round, priorSummary, results }) {
    this.emit({ type: 'council_speaker', agent: name, round });
    const agent = this.loadAgent(name);
    const ctx = this._buildContext(name, priorSummary);

    let parsed;
    let rawContent = '';

    if (this.tools && this.executeTool) {
      const client = getClient(this.config);
      const messages = agent.buildMessages({ context: ctx, task: this.task });

      const loopResult = await agenticLoop({
        client,
        agent: { template: agent.template },
        messages,
        tools: this.tools,
        sessionId: this.sessionId,
        maxIterations: 10,
        summarizer: async (msgs) => mechanicalCompact(msgs),
        executeTool: this.executeTool,
        emit: (event) => {
          // Tokens go to the council_token channel so the council UI can
          // attribute them to the speaking agent and append to the right block.
          if (event.type === 'token') {
            if (this._monitor) this._monitor.reportProgress({ round, agent: name });
            this.emit({ type: 'council_token', agent: name, content: event.content, source: event.source });
            return;
          }
          // Everything else (tool_call_start, tool_call_result, agent_progress,
          // prompt_context, loop_*, etc) passes through tagged with the council
          // agent. sse-handler already routes tool_call_* to the active agent
          // block via currentAgentBlockId, which council_speaker sets up.
          this.emit({ ...event, councilAgent: name });
        },
      });

      rawContent = loopResult.content || '';
      parsed = extractJSON(rawContent);

      const schema = getSchema(agent.template?.schema);
      if (schema && typeof schema.safeParse === 'function') {
        if (parsed) {
          const validation = schema.safeParse(parsed);
          if (validation.success) {
            parsed = validation.data;
          } else {
            const feedback = validation.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
            const retryResponse = await client.chat([
              ...messages,
              { role: 'assistant', content: rawContent },
              { role: 'user', content: `Schema validation failed: ${feedback}. Reply with ONLY valid JSON matching the schema. No prose.` },
            ], { agent: { template: agent.template } });
            const retryParsed = extractJSON(retryResponse?.content);
            if (retryParsed) {
              const retry = schema.safeParse(retryParsed);
              parsed = retry.success ? retry.data : retryParsed;
            }
          }
        } else if (rawContent.trim()) {
          const retryResponse = await client.chat([
            ...messages,
            { role: 'assistant', content: rawContent },
            { role: 'user', content: 'No JSON found in your response. Reply with ONLY a JSON object matching the schema. Start with { end with }.' },
          ], { agent: { template: agent.template } });
          parsed = extractJSON(retryResponse?.content);
        }
      }
    } else {
      const result = await agent.run({
        context: ctx,
        task: this.task,
        sessionId: this.sessionId,
        stream: true,
        onToken: (tok, source) => {
          if (this._monitor) this._monitor.reportProgress({ round, agent: name });
          this.emit({ type: 'council_token', agent: name, content: tok, source });
        },
      });
      parsed = result.parsed ?? null;
      rawContent = result.response?.content || '';
    }

    results[name] = parsed;
    this.lastParsedByAgent[name] = parsed;
    if (parsed && Array.isArray(parsed.findings)) {
      const prior = this.findingsByAgent[name] || [];
      const next = [];
      const seen = new Set(prior.map((f) => f.id));
      for (const f of prior) next.push(f);
      for (const f of parsed.findings) {
        if (!seen.has(f.id)) { next.push(f); seen.add(f.id); }
      }
      this.findingsByAgent[name] = next;
    }
    this.emit({
      type: 'council_statement',
      round,
      agent: name,
      position: extractPosition(parsed),
      content: formatStatement(parsed, rawContent),
      raw: parsed ?? null,
    });
  }

  _buildContext(agentName, priorSummary) {
    const parts = [];
    parts.push(`<artifact>\n${this.artifact}\n</artifact>`);
    if (priorSummary) {
      parts.push(`<prior_round_summary>\n${priorSummary}\n</prior_round_summary>`);
    }
    if (safeLower(agentName) === 'devil-advocate') {
      parts.push(`<consensus_summary>\n${priorSummary || 'No prior consensus yet — assume the council is converging on approval.'}\n</consensus_summary>`);
    }
    return parts.join('\n\n');
  }

  async _summarizeRound(round) {
    if (!round) return '';
    try {
      const summarizer = this.loadAgent('summarizer');
      const ctx = JSON.stringify(round.results, null, 2);
      const result = await summarizer.run({
        context: ctx,
        task: 'Summarize round ' + round.round + ': areas of agreement, disagreement, and new issues raised. Then state the SPECIFIC remaining disagreement as one question and which agents are on each side.',
        sessionId: this.sessionId,
      });
      const summary = (typeof result.parsed === 'string')
        ? result.parsed
        : (result.response?.content || '');
      this.emit({ type: 'council_summary', summary, round: round.round });
      return summary;
    } catch (err) {
      log.warn('round summary failed', { round: round.round, error: err.message });
      return `Round ${round.round} ran with ${Object.keys(round.results).length} agents.`;
    }
  }

  async _resolveTradeoff(convergence, previousExtracted) {
    this.emit({ type: 'council_tradeoff_start', dispute: convergence.remainingDispute || '' });

    const positions = previousExtracted || [];
    const recentRounds = this.transcript.rounds.slice(-2);
    const baseContext = [
      `<artifact>\n${this.artifact}\n</artifact>`,
      `<dispute>\n${convergence.remainingDispute || 'Council split on a genuine trade-off.'}\n</dispute>`,
      `<positions>\n${JSON.stringify(positions, null, 2)}\n</positions>`,
      `<recent_rounds>\n${JSON.stringify(recentRounds, null, 2)}\n</recent_rounds>`,
    ].join('\n\n');

    const researcher = await this._runTradeoffAgent('tradeoff-researcher', baseContext,
      'Research both positions. Cite sources. Stay neutral.');

    const skepticContext = baseContext + `\n\n<researcher_findings>\n${JSON.stringify(researcher, null, 2)}\n</researcher_findings>`;
    const skeptic = await this._runTradeoffAgent('tradeoff-skeptic', skepticContext,
      'Argue against both positions. Challenge the researcher.');

    const deciderContext = baseContext
      + `\n\n<researcher_findings>\n${JSON.stringify(researcher, null, 2)}\n</researcher_findings>`
      + `\n\n<skeptic_critique>\n${JSON.stringify(skeptic, null, 2)}\n</skeptic_critique>`;
    const decider = await this._runTradeoffAgent('tradeoff-decider', deciderContext,
      'Pick the best path given the research and critique. State a tripwire.');

    const resolution = { researcher, skeptic, decider };
    this.emit({ type: 'council_tradeoff_decision', ...resolution });
    return resolution;
  }

  async _runTradeoffAgent(name, context, task) {
    this.emit({ type: 'council_tradeoff_agent_start', agent: name });
    let agent;
    try {
      agent = this.loadAgent(name);
    } catch (err) {
      log.warn('tradeoff agent missing', { name, error: err.message });
      this.emit({ type: 'warning', subtype: 'missing_template', agent: name });
      return null;
    }
    try {
      const result = await agent.run({
        context,
        task,
        sessionId: this.sessionId,
        stream: true,
        onToken: (tok, source) => this.emit({ type: 'council_tradeoff_token', agent: name, content: tok, source }),
      });
      const parsed = result.parsed ?? result.response?.content ?? null;
      this.emit({ type: 'council_tradeoff_agent_complete', agent: name, parsed });
      return parsed;
    } catch (err) {
      log.warn('tradeoff agent failed', { name, error: err.message });
      this.emit({ type: 'warning', subtype: 'tradeoff_agent_failed', agent: name, message: err.message });
      return null;
    }
  }

  async _runNitpicker() {
    this.emit({ type: 'council_speaker', agent: 'nitpicker', round: this.transcript.rounds.length });
    try {
      const nitpicker = this.loadAgent('nitpicker');
      const allFindings = Object.entries(this.findingsByAgent).flatMap(([agent, list]) =>
        (list || []).map((f) => ({ ...f, byAgent: agent })),
      );
      const result = await nitpicker.run({
        context: `<findings>\n${JSON.stringify(allFindings, null, 2)}\n</findings>`,
        task: 'Challenge each finding. Reply with the schema { challenges: [...], satisfied: bool, summary: "" }.',
        sessionId: this.sessionId,
        stream: true,
        onToken: (tok, source) => this.emit({ type: 'council_token', agent: 'nitpicker', content: tok, source }),
      });
      this.transcript.nitpicker = result.parsed ?? null;
    } catch (err) {
      log.warn('nitpicker failed', { error: err.message });
      this.transcript.nitpicker = { satisfied: false, error: err.message };
    }
  }

  _tally(votes, convergence) {
    const counts = { approve: 0, approve_with_changes: 0, reject: 0, abstain: 0 };
    for (const v of votes) counts[v.vote] = (counts[v.vote] || 0) + 1;

    const decided = votes.length - counts.abstain;
    const approving = counts.approve + counts.approve_with_changes;
    const unanimous = decided > 0 && (counts.approve === decided || counts.approve_with_changes === decided);

    let result;
    let deadlock = false;

    if (counts.reject === 0 && counts.approve_with_changes === 0 && counts.approve === decided && decided > 0) {
      result = 'approved';
    } else if (counts.reject === 0) {
      result = 'approved_with_changes';
    } else if (approving > counts.reject) {
      result = 'approved_with_changes';
    } else if (counts.reject > approving) {
      result = 'rejected';
    } else {
      const tieBreak = this._breakTie(votes);
      if (tieBreak === 'reject') {
        result = 'rejected';
      } else if (tieBreak === 'approve' || tieBreak === 'approve_with_changes') {
        result = tieBreak === 'approve' ? 'approved' : 'approved_with_changes';
      } else {
        deadlock = true;
        result = this.mode === 'auto' ? 'auto_resolved' : 'deadlock';
      }
    }

    if (deadlock) {
      const positions = this._splitPositions(votes);
      this.emit({ type: 'council_deadlock', positionA: positions.A, positionB: positions.B });
      if (this.mode === 'auto') {
        const resolved = this._autoResolve(votes);
        result = resolved === 'reject' ? 'rejected' : 'approved_with_changes';
      }
    }

    const allFindings = Object.values(this.findingsByAgent).flat();
    const changes = [...new Set(
      allFindings
        .filter((f) => f.severity === 'critical' || f.severity === 'important')
        .map((f) => f.fix || f.title)
        .filter(Boolean),
    )];

    return {
      result,
      votes,
      changes,
      unanimous,
      deadlock,
      convergence: convergence ? {
        reason: convergence.reason,
        agreedCount: convergence.agreedCount,
        totalAgents: convergence.totalAgents,
        dissenters: convergence.dissenters,
        remainingDispute: convergence.remainingDispute,
      } : null,
    };
  }

  _breakTie(votes) {
    const conservativeOrder = ['attacker', 'critic', 'code-critic', 'security', 'edge-case'];
    const conservativeRejects = votes.filter(
      (v) => conservativeOrder.includes(safeLower(v.agent)) && v.vote === 'reject',
    );
    if (conservativeRejects.length > 0) return 'reject';
    for (const target of conservativeOrder) {
      const v = votes.find((vote) => safeLower(vote.agent) === target);
      if (v) return v.vote;
    }
    return null;
  }

  _splitPositions(votes) {
    const A = votes.filter((v) => v.vote === 'approve' || v.vote === 'approve_with_changes').map((v) => v.agent);
    const B = votes.filter((v) => v.vote === 'reject').map((v) => v.agent);
    return { A, B };
  }

  _autoResolve(votes) {
    const safetyTags = new Set(['security', 'race-condition', 'edge-case', 'error-handling', 'critic', 'code-critic', 'attacker']);
    const safetyVotes = votes.filter((v) => safetyTags.has(safeLower(v.agent)));
    if (safetyVotes.some((v) => v.vote === 'reject')) return 'reject';
    return 'approve_with_changes';
  }
}
