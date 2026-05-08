'use client';

import { useStore } from './store.js';

export function handleSSEEvent(event) {
  const store = useStore.getState();
  switch (event.type) {
    case 'token':
      store.appendToLastMessage(event.content, event.source || 'content');
      return;

    case 'tool_call_start':
      store.startToolCall({ id: event.id, name: event.name, args: event.args });
      return;

    case 'tool_call_result':
      store.completeToolCall({ id: event.id, ok: event.ok, result: event.result, durationMs: event.duration });
      return;

    case 'phase':
      store.setPhase(event.name);
      return;

    case 'agent_start':
      useStore.setState({
        runningAgent: { agent: event.name, sessionId: event.sessionId, duration: 0 },
      });
      return;

    case 'agent_complete':
      useStore.setState((s) => ({
        completedCount: s.completedCount + 1,
        totalTokens: s.totalTokens + (event.tokensUsed?.total_tokens || 0),
      }));
      return;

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

    case 'council_speaker':
      store.setCouncilSpeaker(event.agent, event.round);
      return;

    case 'council_token':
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

    case 'plan_ready':
      store.setPlan({ steps: event.steps, affectedSubsystems: event.affectedSubsystems });
      return;

    case 'review_complete':
      store.setFindings(event.findings || []);
      store.setHealthScore(event.healthScore || null);
      return;

    case 'report_ready':
      // Report path lands in the store so the UI can offer a "View report" link.
      useStore.setState({ lastReportPath: event.path || null });
      return;

    case 'loop_detected':
    case 'loop_warning':
      // Surface as a non-fatal warning; the agentic loop has already broken out.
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
      // Surface the same way as council events so the UI can reuse the
      // existing council surface — but tagged so we don't conflate them.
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
      // Pending → toast appears. Accepted/dismissed/duplicate → resolve toast.
      if (event.status === 'pending') {
        store.pushPendingRule?.({ rule: event.rule, status: 'pending', sessionId: event.sessionId, at: Date.now() });
      } else {
        store.resolvePendingRule?.(event.rule, event.status);
        // Auto-clear after a short delay so the UI doesn't pile up.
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
      // Lightweight surface — let the settings panel poll /api/rules to refresh.
      console.info('[openforge rule cleanup]', event);
      return;

    case 'council_statement':
      // Per-round, per-agent transcript entry — the council emits this after
      // each turn finishes. The council's `position` is a structured object
      // ({ position, confidence, keyPoints, ... }) — flatten to the string
      // stance for rendering and stash the rest under `positionDetails`.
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
      // Inter-round summary from the summarizer agent (areas of agreement /
      // disagreement / remaining dispute). Indexed by round.
      store.setCouncilSummary?.(event.round, event.summary);
      return;

    case 'council_tradeoff_start':
      store.startCouncilTradeoff?.(event.dispute);
      return;
    case 'council_tradeoff_agent_start':
      // Optional: visual signal that a tradeoff agent is running. We rely on
      // the streaming token cursor to show "live", so just no-op for now.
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
      // Stream-time tokens are surfaced via per-agent transcript when the
      // turn ends. No incremental store write needed.
      return;

    case 'report_ready':
      store.setReportContent?.(event.content || null, event.path || null);
      return;

    case 'mode_selected':
      store.setAutoSelectedMode?.({ mode: event.mode, reason: event.reason });
      // Apply unless user already manually overrode mid-session.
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
    case 'vision_server_loading':
      // Informational only; OperationPanel surfaces elapsed time directly.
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
