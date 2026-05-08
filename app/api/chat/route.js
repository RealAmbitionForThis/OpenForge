import { Orchestrator, getQueue, getTokenMonitor, createLogger } from '@openforge/agents';
import { makeEmitter, SSE_HEADERS } from '../../../lib/sse-emit.js';
import { loadSession, appendMessage, updateLastMessage, saveSession } from '../../../lib/sessions/session.js';
import { getProjectRoot } from '../../../lib/project-root.js';
import { getConfig } from '../../../lib/config/loader.js';
import { detectAndLearn } from '../../../lib/learning/runtime.js';
import { understandPhase } from '../../../lib/phases/understand.js';
import { planPhase } from '../../../lib/phases/plan.js';
import { executePhase } from '../../../lib/phases/execute.js';
import { councilReviewPhase } from '../../../lib/phases/council-review.js';
import { reviewPhase } from '../../../lib/phases/review.js';
import { reportPhase } from '../../../lib/phases/report.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const log = createLogger('api/chat');

function pickPhases(mode) {
  switch (mode) {
    case 'build':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'execute', run: executePhase },
        { name: 'report', run: reportPhase },
      ];
    case 'plan':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'report', run: reportPhase },
      ];
    case 'review':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'review', run: reviewPhase },
        { name: 'report', run: reportPhase },
      ];
    case 'council':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'council', run: councilReviewPhase },
        { name: 'report', run: reportPhase },
      ];
    case 'audit':
      return [
        { name: 'understand', run: understandPhase },
        { name: 'review', run: reviewPhase },
        { name: 'report', run: reportPhase },
      ];
    case 'goal':
      // Council review runs BEFORE execute so the plan is debated before any
      // files are written. Report at the end summarizes what was done.
      return [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'council', run: councilReviewPhase },
        { name: 'execute', run: executePhase },
        { name: 'report', run: reportPhase },
      ];
    default:
      return [
        { name: 'understand', run: understandPhase },
        { name: 'plan', run: planPhase },
        { name: 'execute', run: executePhase },
      ];
  }
}

async function runOrchestratedRun({ message, mode, sessionId, emit, signal, autoMode: autoModeOverride, codingModeOverride }) {
  const config = getConfig();
  const projectRoot = getProjectRoot();
  const queue = getQueue();
  const tm = getTokenMonitor();

  const unsub = queue.onSession(sessionId, (eventName, entry) => {
    if (eventName === 'start') emit({ type: 'agent_start', name: entry.agentName, sessionId });
    if (eventName === 'complete') {
      emit({ type: 'agent_complete', name: entry.agentName, sessionId, tokensUsed: entry.tokensUsed });
      if (entry.tokensUsed) tm.track(sessionId, entry.agentName, entry.phase || 'unknown', entry.tokensUsed);
    }
    if (eventName === 'failed') emit({ type: 'error', message: entry.error || `agent ${entry.agentName} failed` });
  });

  const phases = pickPhases(mode);
  // autoMode resolution: explicit per-request override > config flag > false.
  // Per-request override lets the UI launch a single auto-mode run without
  // flipping the persistent config.
  const autoMode = typeof autoModeOverride === 'boolean'
    ? autoModeOverride
    : !!config?.auto_mode?.enabled;
  // codingMode passed in body is the user override (sidebar / /mode slash).
  // If absent, plan phase's mode-selector picks one and downstream phases use
  // it via prior.plan.codingMode.
  const ctx = {
    goal: message,
    message,
    target: message,
    mode,
    autoMode,
    codingModeOverride: codingModeOverride || null,
  };
  for (const p of phases) {
    p.run = wrapWithCtx(p.run, ctx);
  }

  let assistantContent = '';
  const onTokenInterceptor = (event) => {
    if (event.type === 'token' && event.source === 'content') assistantContent += event.content;
    emit(event);
  };

  const orch = new Orchestrator({
    phases,
    sessionId,
    projectRoot,
    config,
    emit: onTokenInterceptor,
    abortSignal: signal,
    autoMode,
  });

  try {
    const result = await orch.run();
    const summary = formatSummary(mode, result.artifacts);
    if (summary) {
      assistantContent += (assistantContent ? '\n\n' : '') + summary;
    }
    updateLastMessage(sessionId, { content: assistantContent });
    return result;
  } finally {
    unsub();
  }
}

function wrapWithCtx(runFn, sharedCtx) {
  return async (ctx, emit) => runFn({ ...ctx, ...sharedCtx }, emit);
}

function formatSummary(mode, artifacts) {
  const lines = [];
  if (artifacts.plan?.plan) {
    const steps = artifacts.plan.plan.steps || [];
    lines.push(`**Plan (${steps.length} steps)**`);
    for (const s of steps.slice(0, 8)) {
      lines.push(`- ${s.id}. ${s.description}${s.files?.length ? ` (${s.files.join(', ')})` : ''}`);
    }
  }
  if (artifacts.execute) {
    const filesChanged = artifacts.execute.filesChanged || [];
    lines.push(`\n**Executed:** ${artifacts.execute.stepsExecuted} step(s); ${filesChanged.length} file(s) changed.`);
    if (filesChanged.length) lines.push(`Files: ${filesChanged.join(', ')}`);
  }
  if (artifacts.council?.verdict) {
    const v = artifacts.council.verdict;
    lines.push(`\n**Council verdict:** ${v.result}${v.unanimous ? ' (unanimous)' : ''}`);
    if (v.changes?.length) {
      lines.push('Required changes:');
      for (const c of v.changes.slice(0, 5)) lines.push(`- ${c}`);
    }
  }
  if (artifacts.review?.findings) {
    const counts = countSeverities(artifacts.review.findings);
    lines.push(`\n**Review:** health ${artifacts.review.healthScore}/100. ${counts.critical} critical, ${counts.important} important, ${counts.minor} minor, ${counts.nit} nit.`);
  }
  if (artifacts.report?.reportPath) {
    lines.push(`\n_Full report visible in the **Report** panel on the right._`);
  }
  return lines.join('\n');
}

function countSeverities(findings) {
  const counts = { critical: 0, important: 0, minor: 0, nit: 0 };
  for (const f of findings) counts[f.severity] = (counts[f.severity] || 0) + 1;
  return counts;
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const { message, sessionId, mode = 'build', codingMode, autoMode: autoModeOverride } = body;
  if (!message || !sessionId) {
    return Response.json({ error: 'message and sessionId required' }, { status: 400 });
  }
  const session = loadSession(sessionId);
  if (!session) return Response.json({ error: 'session not found' }, { status: 404 });

  if (mode !== session.mode) {
    session.mode = mode;
    saveSession(session);
  }

  // Capture the previous assistant message BEFORE we push a new empty one —
  // detector reads it to decide if `message` is a correction.
  const priorMessages = session.messages || [];
  const previousAssistantMsg = [...priorMessages].reverse().find((m) => m.role === 'assistant')?.content || null;

  appendMessage(sessionId, { role: 'user', content: message });
  appendMessage(sessionId, { role: 'assistant', content: '' });

  const stream = new ReadableStream({
    async start(controller) {
      const emitter = makeEmitter(controller);
      const keepalive = setInterval(() => emitter.keepalive(), 15000);
      const onAbort = () => { clearInterval(keepalive); emitter.done(); };
      request.signal.addEventListener('abort', onAbort, { once: true });

      // Fire-and-forget correction learning. Non-blocking — coder run starts
      // immediately; the user sees a toast asynchronously when a rule emerges.
      detectAndLearn({
        userMessage: message,
        previousAssistantMessage: previousAssistantMsg,
        sessionId,
        config: getConfig(),
        projectRoot: getProjectRoot(),
        emit: (e) => emitter.emit(e),
      }).catch((err) => log.error('learning pipeline crashed', { error: err.message }));

      try {
        await runOrchestratedRun({
          message,
          mode,
          sessionId,
          autoMode: autoModeOverride,
          codingModeOverride: codingMode || null,
          emit: (e) => emitter.emit(e),
          signal: request.signal,
        });
      } catch (err) {
        log.error('orchestrated run failed', { error: err.message, mode, sessionId });
        emitter.emit({ type: 'error', message: err.message });
      } finally {
        clearInterval(keepalive);
        emitter.done();
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
