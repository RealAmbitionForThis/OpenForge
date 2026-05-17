'use client';

import { useStore } from './store.js';
import { EVENT } from './constants/events.js';
import { PHASE_LABELS, getAgentColor, getAgentLabel } from './constants/ui.js';
import { clog } from './client-log.js';
import { getTokenRate } from './util/token-rate.js';

export function handleSSEEventWithSeq(event) {
  if (event.type === EVENT.DONE) return;
  const store = useStore.getState();
  if (event.seq != null && event.seq <= store.lastProcessedSeq) return;
  handleSSEEvent(event);
  if (event.seq != null) {
    useStore.setState({ lastProcessedSeq: event.seq });
  }
}

export function handleSSEEvent(event) {
  const store = useStore.getState();
  switch (event.type) {
    case EVENT.USER_MESSAGE:
      if (store.isReplaying) {
        store.addMessage({ role: 'user', content: event.content });
      }
      return;

    case EVENT.TOKEN:
      store.appendContent(event.content, event.source || 'content');
      if ((event.source || 'content') === 'content') {
        getTokenRate().recordContent(event.content);
      }
      return;

    case EVENT.TOOL_CALL_START:
      store.addToolCall({ id: event.id, name: event.name, args: event.args });
      return;

    case EVENT.TOOL_CALL_ARGS:
      store.updateToolCallArgsById({ id: event.id, args: event.args });
      return;

    case EVENT.TOOL_CALL_RESULT:
      store.completeToolCallById({ id: event.id, ok: event.ok, result: event.result, durationMs: event.duration });
      return;

    case EVENT.PHASE: {
      const phaseName = (event.name || '').split(':')[0];
      store.setPhase(event.name);
      if (phaseName === 'chat') return;

      const stepMatch = (event.name || '').match(/^execute:step:(\d+)/);
      if (stepMatch && event.status === 'in_progress') {
        const stepIdx = parseInt(stepMatch[1], 10);
        const state = useStore.getState();
        const total = state.executeStepTotal || 0;
        store.setExecuteProgress(stepIdx, Math.max(total, stepIdx));
        store.clearCriticCycle?.();
      }

      if (event.status === 'in_progress') {
        if (!useStore.getState().pipelineStartedAt) {
          useStore.setState({ pipelineStartedAt: Date.now() });
        }
        const msgs = useStore.getState().messages;
        const last = msgs[msgs.length - 1];
        if (last?.type === 'phase' && last.name === event.name) return;
        store.addPhaseMessage({
          name: event.name,
          label: PHASE_LABELS[phaseName] || phaseName,
          status: 'in_progress',
        });
      } else if (event.status === 'complete' || event.status === 'failed') {
        store.updatePhaseStatus(event.name, event.status);
      }
      return;
    }

    case EVENT.AGENT_START: {
      const name = event.name || 'agent';
      store.addAgentBlock({
        name,
        label: getAgentLabel(name),
        color: getAgentColor(name),
        role: event.role || name,
        schema: event.schema,
      });
      const startedAt = Date.now();
      getTokenRate().startCall(startedAt);
      useStore.setState({
        runningAgent: { agent: name, sessionId: event.sessionId, duration: 0 },
        currentAgentStartedAt: startedAt,
        currentTokRate: 0,
      });
      return;
    }

    case EVENT.AGENT_COMPLETE: {
      store.completeCurrentAgent();
      const tokens = event.tokensUsed?.total_tokens || 0;
      const finalRate = getTokenRate().finishCall();
      useStore.setState((s) => ({
        completedCount: s.completedCount + 1,
        totalTokens: s.totalTokens + tokens,
        promptTokens: s.promptTokens + (event.tokensUsed?.prompt_tokens || 0),
        completionTokens: s.completionTokens + (event.tokensUsed?.completion_tokens || 0),
        runningAgent: null,
        currentAgentStartedAt: null,
        currentTokRate: 0,
        lastCompletedTokRate: finalRate || s.lastCompletedTokRate,
      }));
      if (tokens > 0) {
        const currentPhase = useStore.getState().currentPhase;
        const phaseName = (currentPhase || '').split(':')[0] || 'unknown';
        store.addPhaseTokens(phaseName, tokens);
      }
      return;
    }

    case EVENT.COUNCIL_START:
      store.startCouncil({ members: event.members });
      return;

    case EVENT.PROMPT_CONTEXT:
      store.setPromptContext({
        agent: event.agent,
        iteration: event.iteration,
        breakdown: event.breakdown,
        systemPromptPreview: event.systemPromptPreview,
        trimmedCount: event.trimmedCount || 0,
        compacted: event.compacted || false,
        contextBudget: event.contextBudget || 0,
        inputBudget: event.inputBudget || 0,
        utilizationPercent: event.utilizationPercent || 0,
        timestamp: Date.now(),
      });
      return;

    case EVENT.COUNCIL_COMPOSITION:
      store.setCouncilComposition({
        categories: event.categories,
        members: event.members,
        reason: event.reason,
      });
      return;

    case EVENT.COUNCIL_CONVERGENCE:
      store.setCouncilConvergence({
        round: event.round,
        converged: event.converged,
        reason: event.reason,
        agreedCount: event.agreedCount,
        totalAgents: event.totalAgents,
        dissenters: event.dissenters,
        remainingDispute: event.remainingDispute,
      });
      return;

    case EVENT.REVIEW_COMPOSITION:
      store.setReviewComposition({
        members: event.members,
        categories: event.categories,
        reason: event.reason,
        mode: event.mode,
      });
      return;

    case EVENT.COUNCIL_ROUND:
      store.addRoundDivider(event.round);
      return;

    case EVENT.COUNCIL_SPEAKER: {
      const agent = event.agent || 'speaker';
      store.addAgentBlock({
        name: agent,
        label: getAgentLabel(agent),
        color: getAgentColor(agent),
        role: 'council',
      });
      store.setCouncilSpeaker(agent, event.round);
      return;
    }

    case EVENT.COUNCIL_TOKEN:
      store.appendContent(event.content, event.source === 'thinking' ? 'thinking' : 'content');
      if (event.source === 'thinking') {
        store.appendCouncilThinking(event.agent, event.content);
      } else {
        store.appendCouncilStatement(event.agent, event.content);
      }
      return;

    case EVENT.COUNCIL_VOTE:
      store.addCouncilVote({ agent: event.agent, vote: event.vote });
      return;

    case EVENT.COUNCIL_VERDICT:
      store.setCouncilVerdict(event);
      return;

    case EVENT.COUNCIL_DEADLOCK:
      store.setCouncilDeadlock(event);
      return;

    case EVENT.COUNCIL_STATEMENT:
      store.completeCurrentAgent();
      store.appendCouncilTranscript?.({
        round: event.round,
        agent: event.agent,
        position: typeof event.position === 'string'
          ? event.position
          : (event.position?.position || null),
        positionDetails: typeof event.position === 'object' ? event.position : null,
        content: typeof event.content === 'string'
          ? event.content
          : (event.content == null ? '' : JSON.stringify(event.content).slice(0, 500)),
      });
      return;

    case EVENT.COUNCIL_SUMMARY:
      store.setCouncilSummary?.(event.round, event.summary);
      return;

    case EVENT.COUNCIL_TRADEOFF_START:
      store.startCouncilTradeoff?.(event.dispute);
      return;
    case EVENT.COUNCIL_TRADEOFF_AGENT_START:
      return;
    case EVENT.COUNCIL_TRADEOFF_AGENT_COMPLETE:
      store.setCouncilTradeoffAgent?.(
        event.agent === 'tradeoff-researcher' ? 'researcher'
          : event.agent === 'tradeoff-skeptic' ? 'skeptic'
          : event.agent === 'tradeoff-decider' ? 'decider'
          : event.agent,
        event.parsed,
      );
      return;
    case EVENT.COUNCIL_TRADEOFF_DECISION:
      store.finishCouncilTradeoff?.({
        researcher: event.researcher,
        skeptic: event.skeptic,
        decider: event.decider,
      });
      return;
    case EVENT.COUNCIL_TRADEOFF_TOKEN:
      return;

    case EVENT.PLAN_READY:
      store.setPlan({ steps: event.steps, affectedSubsystems: event.affectedSubsystems });
      store.setExecuteProgress(0, (event.steps || []).length);
      return;

    case EVENT.REVIEW_COMPLETE:
      store.setFindings(event.findings || []);
      store.setHealthScore(event.healthScore || null);
      return;

    case EVENT.REPORT_READY:
      store.setReportContent?.(event.content || null, event.path || null);
      return;

    case EVENT.LOOP_DETECTED:
    case EVENT.LOOP_WARNING:
      clog.warn('[openforge agentic-loop]', event);
      return;

    case EVENT.TOOL_CALL_PENDING_APPROVAL:
      store.setDiffPreview(event);
      return;

    case EVENT.ERROR:
      store.addMessage({ role: 'system', content: event.message, isError: true });
      return;

    case EVENT.WARNING:
      if (event.subtype === 'critic_fix_cycle') {
        store.setCriticCycle?.({
          stepId: event.step,
          cycle: event.cycle,
          maxCycles: event.maxCycles,
          remaining: event.remaining,
        });
      } else if (event.subtype === 'critic_passed' || event.subtype === 'critic_max_cycles_exhausted') {
        store.clearCriticCycle?.();
      }
      clog.warn('[openforge warning]', event);
      return;

    case EVENT.VISUAL_TESTING_SKIPPED:
      store.visualTestingSkipped?.(event.reason);
      return;

    case EVENT.VISUAL_COUNCIL_START:
    case EVENT.VISUAL_COUNCIL_ROUND:
    case EVENT.VISUAL_COUNCIL_SPEAKER:
    case EVENT.VISUAL_COUNCIL_CONVERGENCE:
      useStore.setState((s) => ({
        visualTesting: { ...(s.visualTesting || {}), lastEvent: event },
      }));
      return;

    case EVENT.VISUAL_TESTING_PAGE_START:
      store.startVisualTesting?.();
      return;

    case EVENT.VISUAL_TESTING_SCREENSHOT:
      store.addVisualScreenshot?.({
        page: event.page,
        screenshot: event.screenshot,
        hasIssues: event.hasIssues,
      });
      return;

    case EVENT.VISUAL_TESTING_COMPLETE:
      store.finishVisualTesting?.({
        reportPath: event.reportPath,
        fixed: event.fixed,
        deferred: event.deferred,
        dismissed: event.dismissed,
        unresolved: event.unresolved,
      });
      return;

    case EVENT.VISUAL_TESTING_DONE:
      store.finishVisualTesting?.(event.result);
      return;

    case EVENT.RULE_LEARNED:
      if (event.status === 'pending') {
        store.pushPendingRule?.({ rule: event.rule, status: 'pending', sessionId: event.sessionId, at: Date.now() });
      } else {
        store.resolvePendingRule?.(event.rule, event.status);
        setTimeout(() => store.removePendingRule?.(event.rule), 4000);
      }
      return;

    case EVENT.LEARNING_CONTEXT_OVERFLOW:
      store.setLearningContextWarning?.({
        ruleCount: event.ruleCount,
        tokens: event.tokens,
        softCap: event.softCap,
        message: event.message,
        at: Date.now(),
      });
      return;

    case EVENT.RULE_CLEANUP_START:
    case EVENT.RULE_CLEANUP_COMPLETE:
      clog.info('[openforge rule cleanup]', event);
      return;

    case EVENT.MODE_SELECTED:
      store.setAutoSelectedMode?.({ mode: event.mode, reason: event.reason });
      if (useStore.getState().modeOverriddenBy !== 'user') {
        useStore.setState({ codingMode: event.mode });
      }
      return;

    case EVENT.LLM_STALL:
      store.pushStallNotification?.({
        kind: 'llm',
        agent: event.agent,
        message: `LLM silent for ${Math.round((event.silent_for || 0) / 1000)}s — may be stuck. Waiting…`,
      });
      return;
    case EVENT.AGENT_STALL:
      store.pushStallNotification?.({
        kind: 'agent',
        agent: event.agent,
        message: `Agent ${event.agent} silent for ${Math.round((event.silent_for || 0) / 1000)}s — ${event.hint || 'may be stuck'}.`,
      });
      return;
    case EVENT.BASH_STALL:
      store.pushStallNotification?.({
        kind: 'bash',
        message: `Command silent for ${Math.round((event.silent_for || 0) / 1000)}s — may be deadlocked.`,
      });
      return;
    case EVENT.COUNCIL_STALL:
      store.pushStallNotification?.({
        kind: 'council',
        message: `Council silent for ${Math.round((event.silent_for || 0) / 1000)}s — debate may be stuck.`,
      });
      return;
    case EVENT.BROWSER_STALL:
      store.pushStallNotification?.({
        kind: 'browser',
        message: `Browser silent on ${event.page} for ${Math.round((event.silent_for || 0) / 1000)}s.`,
      });
      return;
    case EVENT.CLEANUP_CYCLE:
      store.setCleanupCycle?.(event.cycle, event.maxCycles);
      return;
    case EVENT.CLEANUP_REVIEW_DONE:
      store.setCleanupFindings?.(event.cycle, event.total, event.actionable);
      return;
    case EVENT.CLEANUP_CLEAN:
      store.setCleanupDone?.(event.cycle, true);
      return;
    case EVENT.CLEANUP_COUNCIL_REJECTED:
      store.setCleanupDone?.(event.cycle, false);
      return;

    case EVENT.VISION_SERVER_LOADING:
      return;

    case EVENT.AGENT_PROGRESS:
    case EVENT.COUNCIL_PROGRESS:
      return;
    case EVENT.STEER:
      clog.info('[openforge steer]', event.agent, event.content);
      return;
    case EVENT.PHASE_CACHED:
      clog.info('[openforge phase_cached]', event.name);
      return;
    case EVENT.PLAN_APPROVAL_REQUIRED:
      clog.info('[openforge plan_approval_required]', event.sessionId);
      return;
    case EVENT.PLAN_REVIEW_COMPLETE:
      clog.info('[openforge plan_review_complete]', event);
      return;
    case EVENT.VISUAL_TESTING_FIX_CYCLE_START:
    case EVENT.VISUAL_TESTING_FIX_CYCLE_DONE:
    case EVENT.VISUAL_TESTING_NO_FINDINGS:
      clog.info('[openforge visual_testing]', event.type, event);
      return;
    case EVENT.LLM_TIMEOUT:
    case EVENT.AGENT_TIMEOUT:
    case EVENT.BASH_TIMEOUT:
    case EVENT.BROWSER_TIMEOUT:
    case EVENT.VISION_SERVER_TIMEOUT:
      store.pushStallNotification?.({
        kind: 'timeout',
        message: `${event.type.replace('_', ' ')}${event.agent ? `: ${event.agent}` : ''}`,
      });
      return;

    default:
      return;
  }
}
