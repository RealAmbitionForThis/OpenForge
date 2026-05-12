'use client';

import { useStore } from './store.js';
import { getAgentColor, getAgentLabel } from './agent-colors.js';

const PHASE_LABELS = {
  understand: 'Understanding codebase',
  plan: 'Planning steps',
  execute: 'Executing changes',
  review: 'Reviewing code',
  council: 'Council debating',
  report: 'Generating report',
  verify: 'Verifying changes',
  cleanup: 'Cleaning up code',
  'cleanup:review': 'Reviewing for issues',
  'cleanup:plan': 'Planning fixes',
  'cleanup:council': 'Council reviewing fixes',
  'cleanup:execute': 'Applying fixes',
};

export function handleSSEEventWithSeq(event) {
  if (event.type === '__done') return;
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
    case 'user_message':
      if (store.isReplaying) {
        store.addMessage({ role: 'user', content: event.content });
      }
      return;

    case 'token':
      if (store.currentAgentBlockId) {
        if (event.source === 'thinking') {
          store.appendToCurrentAgentThinking(event.content);
        } else {
          store.appendToCurrentAgentContent(event.content);
        }
      } else {
        store.appendToLastMessage(event.content, event.source || 'content');
      }
      return;

    case 'tool_call_start':
      if (store.currentAgentBlockId) {
        store.addToolCallToCurrentAgent({ id: event.id, name: event.name, args: event.args });
      } else {
        store.startToolCall({ id: event.id, name: event.name, args: event.args });
      }
      return;

    case 'tool_call_result':
      if (store.currentAgentBlockId) {
        store.completeToolCallOnCurrentAgent({ id: event.id, ok: event.ok, result: event.result, durationMs: event.duration });
      } else {
        store.completeToolCall({ id: event.id, ok: event.ok, result: event.result, durationMs: event.duration });
      }
      return;

    case 'phase': {
      const phaseName = (event.name || '').split(':')[0];
      store.setPhase(event.name);
      if (phaseName === 'chat') return;

      const stepMatch = (event.name || '').match(/^execute:step:(\d+)/);
      if (stepMatch && event.status === 'in_progress') {
        const stepIdx = parseInt(stepMatch[1], 10);
        const state = useStore.getState();
        const total = state.executeStepTotal || 0;
        store.setExecuteProgress(stepIdx, Math.max(total, stepIdx));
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

    case 'agent_start': {
      const name = event.name || 'agent';
      store.addAgentBlock({
        name,
        label: getAgentLabel(name),
        color: getAgentColor(name),
        role: event.role || name,
      });
      useStore.setState({
        runningAgent: { agent: name, sessionId: event.sessionId, duration: 0 },
      });
      return;
    }

    case 'agent_complete': {
      store.completeCurrentAgent();
      const tokens = event.tokensUsed?.total_tokens || 0;
      useStore.setState((s) => ({
        completedCount: s.completedCount + 1,
        totalTokens: s.totalTokens + tokens,
        promptTokens: s.promptTokens + (event.tokensUsed?.prompt_tokens || 0),
        completionTokens: s.completionTokens + (event.tokensUsed?.completion_tokens || 0),
        runningAgent: null,
      }));
      if (tokens > 0) {
        const currentPhase = useStore.getState().currentPhase;
        const phaseName = (currentPhase || '').split(':')[0] || 'unknown';
        store.addPhaseTokens(phaseName, tokens);
      }
      return;
    }

    case 'council_start':
      store.startCouncil({ members: event.members });
      return;

    case 'council_composition':
      store.setCouncilComposition({
        categories: event.categories,
        members: event.members,
        reason: event.reason,
      });
      return;

    case 'council_convergence':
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

    case 'review_composition':
      store.setReviewComposition({
        members: event.members,
        categories: event.categories,
        reason: event.reason,
        mode: event.mode,
      });
      return;

    case 'council_round':
      store.addRoundDivider(event.round);
      return;

    case 'council_speaker': {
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

    case 'council_token':
      if (store.currentAgentBlockId) {
        if (event.source === 'thinking') {
          store.appendToCurrentAgentThinking(event.content);
        } else {
          store.appendToCurrentAgentContent(event.content);
        }
      }
      store.appendCouncilStatement(event.agent, event.content);
      return;

    case 'council_vote':
      store.addCouncilVote({ agent: event.agent, vote: event.vote });
      return;

    case 'council_verdict':
      store.setCouncilVerdict(event);
      return;

    case 'council_deadlock':
      store.setCouncilDeadlock(event);
      return;

    case 'council_statement':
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

    case 'council_summary':
      store.setCouncilSummary?.(event.round, event.summary);
      return;

    case 'council_tradeoff_start':
      store.startCouncilTradeoff?.(event.dispute);
      return;
    case 'council_tradeoff_agent_start':
      return;
    case 'council_tradeoff_agent_complete':
      store.setCouncilTradeoffAgent?.(
        event.agent === 'tradeoff-researcher' ? 'researcher'
          : event.agent === 'tradeoff-skeptic' ? 'skeptic'
          : event.agent === 'tradeoff-decider' ? 'decider'
          : event.agent,
        event.parsed,
      );
      return;
    case 'council_tradeoff_decision':
      store.finishCouncilTradeoff?.({
        researcher: event.researcher,
        skeptic: event.skeptic,
        decider: event.decider,
      });
      return;
    case 'council_tradeoff_token':
      return;

    case 'plan_ready':
      store.setPlan({ steps: event.steps, affectedSubsystems: event.affectedSubsystems });
      store.setExecuteProgress(0, (event.steps || []).length);
      return;

    case 'review_complete':
      store.setFindings(event.findings || []);
      store.setHealthScore(event.healthScore || null);
      return;

    case 'report_ready':
      store.setReportContent?.(event.content || null, event.path || null);
      return;

    case 'loop_detected':
    case 'loop_warning':
      console.warn('[openforge agentic-loop]', event);
      return;

    case 'tool_call_pending_approval':
      store.setDiffPreview(event);
      return;

    case 'error':
      store.addMessage({ role: 'system', content: event.message, isError: true });
      return;

    case 'warning':
      console.warn('[openforge warning]', event);
      return;

    case 'visual_testing_skipped':
      store.visualTestingSkipped?.(event.reason);
      return;

    case 'visual_council_start':
    case 'visual_council_round':
    case 'visual_council_speaker':
    case 'visual_council_convergence':
      useStore.setState((s) => ({
        visualTesting: { ...(s.visualTesting || {}), lastEvent: event },
      }));
      return;

    case 'visual_testing_page_start':
      store.startVisualTesting?.();
      return;

    case 'visual_testing_screenshot':
      store.addVisualScreenshot?.({
        page: event.page,
        screenshot: event.screenshot,
        hasIssues: event.hasIssues,
      });
      return;

    case 'visual_testing_complete':
      store.finishVisualTesting?.({
        reportPath: event.reportPath,
        fixed: event.fixed,
        deferred: event.deferred,
        dismissed: event.dismissed,
        unresolved: event.unresolved,
      });
      return;

    case 'visual_testing_done':
      store.finishVisualTesting?.(event.result);
      return;

    case 'rule_learned':
      if (event.status === 'pending') {
        store.pushPendingRule?.({ rule: event.rule, status: 'pending', sessionId: event.sessionId, at: Date.now() });
      } else {
        store.resolvePendingRule?.(event.rule, event.status);
        setTimeout(() => store.removePendingRule?.(event.rule), 4000);
      }
      return;

    case 'learning_context_overflow':
      store.setLearningContextWarning?.({
        ruleCount: event.ruleCount,
        tokens: event.tokens,
        softCap: event.softCap,
        message: event.message,
        at: Date.now(),
      });
      return;

    case 'rule_cleanup_start':
    case 'rule_cleanup_complete':
      console.info('[openforge rule cleanup]', event);
      return;

    case 'mode_selected':
      store.setAutoSelectedMode?.({ mode: event.mode, reason: event.reason });
      if (useStore.getState().modeOverriddenBy !== 'user') {
        useStore.setState({ codingMode: event.mode });
      }
      return;

    case 'llm_stall':
      store.pushStallNotification?.({
        kind: 'llm',
        agent: event.agent,
        message: `LLM silent for ${Math.round((event.silent_for || 0) / 1000)}s — may be stuck. Waiting…`,
      });
      return;
    case 'agent_stall':
      store.pushStallNotification?.({
        kind: 'agent',
        agent: event.agent,
        message: `Agent ${event.agent} silent for ${Math.round((event.silent_for || 0) / 1000)}s — ${event.hint || 'may be stuck'}.`,
      });
      return;
    case 'bash_stall':
      store.pushStallNotification?.({
        kind: 'bash',
        message: `Command silent for ${Math.round((event.silent_for || 0) / 1000)}s — may be deadlocked.`,
      });
      return;
    case 'council_stall':
      store.pushStallNotification?.({
        kind: 'council',
        message: `Council silent for ${Math.round((event.silent_for || 0) / 1000)}s — debate may be stuck.`,
      });
      return;
    case 'browser_stall':
      store.pushStallNotification?.({
        kind: 'browser',
        message: `Browser silent on ${event.page} for ${Math.round((event.silent_for || 0) / 1000)}s.`,
      });
      return;
    case 'cleanup_cycle':
      store.setCleanupCycle?.(event.cycle, event.maxCycles);
      return;
    case 'cleanup_review_done':
      store.setCleanupFindings?.(event.cycle, event.total, event.actionable);
      return;
    case 'cleanup_clean':
      store.setCleanupDone?.(event.cycle, true);
      return;
    case 'cleanup_council_rejected':
      store.setCleanupDone?.(event.cycle, false);
      return;

    case 'vision_server_loading':
      return;
    case 'llm_timeout':
    case 'agent_timeout':
    case 'bash_timeout':
    case 'browser_timeout':
    case 'vision_server_timeout':
      store.pushStallNotification?.({
        kind: 'timeout',
        message: `${event.type.replace('_', ' ')}${event.agent ? `: ${event.agent}` : ''}`,
      });
      return;

    default:
      return;
  }
}
