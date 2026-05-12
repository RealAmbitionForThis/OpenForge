import { Orchestrator, getQueue, getTokenMonitor, createLogger, clearSteerQueue, clearCheckpoint } from '@openforge/agents';
import { loadSession, updateLastMessage, saveSession } from '../sessions/session.js';
import { getProjectRoot } from '../project-root.js';
import { getConfig } from '../config/loader.js';
import { detectAndLearn } from '../learning/runtime.js';
import { initEventLog, appendEvent, stripDoneMarker } from '../sessions/event-log.js';
import { getEventBus } from './event-bus.js';
import { pickPhases, wrapWithCtx, formatSummary } from './phases.js';
import { saveDecisionLog } from '../phases/decision-log.js';

const log = createLogger('pipeline/runner');

class PipelineRunner {
  constructor() {
    this.active = new Map();
    this._cleanupTimers = new Map();
  }

  start({ sessionId, message, mode = 'build', codingMode, autoMode, previousAssistantMsg }) {
    const pendingCleanup = this._cleanupTimers.get(sessionId);
    if (pendingCleanup) {
      clearTimeout(pendingCleanup);
      this._cleanupTimers.delete(sessionId);
    }

    if (this.active.has(sessionId)) {
      const entry = this.active.get(sessionId);
      if (entry.status === 'running') {
        return { sessionId, status: 'already_running' };
      }
    }

    const session = loadSession(sessionId);
    if (!session) throw new Error(`session ${sessionId} not found`);

    const abortController = new AbortController();
    const entry = {
      promise: null,
      abortController,
      status: 'running',
      startedAt: Date.now(),
      error: null,
    };

    initEventLog(sessionId);

    entry.promise = this._execute({
      sessionId, message, mode, codingMode, autoMode, previousAssistantMsg,
      abortController,
    }).catch((err) => {
      log.error('pipeline crashed', { sessionId, error: err.message });
    });

    this.active.set(sessionId, entry);
    return { sessionId, status: 'started' };
  }

  startResume({ sessionId, message }) {
    const pendingCleanup = this._cleanupTimers.get(sessionId);
    if (pendingCleanup) {
      clearTimeout(pendingCleanup);
      this._cleanupTimers.delete(sessionId);
    }

    if (this.active.has(sessionId)) {
      const entry = this.active.get(sessionId);
      if (entry.status === 'running') {
        return { sessionId, status: 'already_running' };
      }
    }

    const session = loadSession(sessionId);
    if (!session) throw new Error(`session ${sessionId} not found`);

    const abortController = new AbortController();
    const entry = {
      promise: null,
      abortController,
      status: 'running',
      startedAt: Date.now(),
      error: null,
    };

    // Don't truncate the event log on resume — append to existing
    entry.promise = this._executeResume({
      sessionId, message: message || '', mode: session.mode, codingMode: session.codingMode,
      abortController,
    }).catch((err) => {
      log.error('pipeline resume crashed', { sessionId, error: err.message });
    });

    this.active.set(sessionId, entry);
    return { sessionId, status: 'started' };
  }

  abort(sessionId) {
    const entry = this.active.get(sessionId);
    if (!entry || entry.status !== 'running') return false;
    entry.abortController.abort();
    return true;
  }

  getStatus(sessionId) {
    const entry = this.active.get(sessionId);
    if (!entry) return { status: 'idle' };
    return {
      status: entry.status,
      startedAt: entry.startedAt,
      error: entry.error,
    };
  }

  isRunning(sessionId) {
    const entry = this.active.get(sessionId);
    return entry?.status === 'running';
  }

  async _execute({ sessionId, message, mode, codingMode, autoMode, previousAssistantMsg, abortController }) {
    const config = getConfig();
    const projectRoot = getProjectRoot();
    const queue = getQueue();
    const tm = getTokenMonitor();
    const bus = getEventBus();

    const emit = (event) => {
      const seq = appendEvent(sessionId, event);
      bus.publish(sessionId, { ...event, seq, ts: Date.now() });
    };

    emit({ type: 'user_message', content: message });

    const unsub = queue.onSession(sessionId, (eventName, entry) => {
      if (eventName === 'start') emit({ type: 'agent_start', name: entry.agentName, sessionId });
      if (eventName === 'complete') {
        emit({ type: 'agent_complete', name: entry.agentName, sessionId, tokensUsed: entry.tokensUsed });
        if (entry.tokensUsed) tm.track(sessionId, entry.agentName, entry.phase || 'unknown', entry.tokensUsed);
      }
      if (eventName === 'failed') emit({ type: 'error', message: entry.error || `agent ${entry.agentName} failed` });
    });

    const phases = pickPhases(mode);
    const autoModeResolved = typeof autoMode === 'boolean'
      ? autoMode
      : !!config?.auto_mode?.enabled;
    const ctx = {
      goal: message,
      message,
      target: message,
      mode,
      autoMode: autoModeResolved,
      codingModeOverride: codingMode || null,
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
      abortSignal: abortController.signal,
      autoMode: autoModeResolved,
    });

    const activeEntry = this.active.get(sessionId);

    try {
      detectAndLearn({
        userMessage: message,
        previousAssistantMessage: previousAssistantMsg,
        sessionId,
        config,
        projectRoot,
        emit,
      }).catch((err) => log.error('learning pipeline crashed', { error: err.message }));

      const result = await orch.run();

      try { saveDecisionLog({ projectRoot, sessionId, artifacts: result.artifacts }); } catch {}

      const summary = formatSummary(mode, result.artifacts);
      if (summary) {
        assistantContent += (assistantContent ? '\n\n' : '') + summary;
      }
      updateLastMessage(sessionId, { content: assistantContent });

      if (activeEntry) {
        activeEntry.status = 'complete';
      }
      clearCheckpoint(projectRoot, sessionId);
      emit({ type: '__done', status: 'complete' });
    } catch (err) {
      const status = err.code === 'ABORTED' ? 'aborted' : 'failed';
      log.error('orchestrated run failed', { error: err.message, mode, sessionId });
      emit({ type: 'error', message: err.message });
      if (activeEntry) {
        activeEntry.status = status;
        activeEntry.error = err.message;
      }
      emit({ type: '__done', status, error: err.message });
    } finally {
      unsub();
      clearSteerQueue(sessionId);
      setTimeout(() => {
        if (this.active.get(sessionId) === activeEntry) {
          this.active.delete(sessionId);
        }
      }, 60000);
      this._cleanupTimers.set(sessionId, setTimeout(() => {
        this._cleanupTimers.delete(sessionId);
        bus.cleanup(sessionId);
      }, 30000));
    }
  }

  async _executeResume({ sessionId, message, mode, codingMode, abortController }) {
    const config = getConfig();
    const projectRoot = getProjectRoot();
    const queue = getQueue();
    const tm = getTokenMonitor();
    const bus = getEventBus();

    stripDoneMarker(sessionId);

    const emit = (event) => {
      const seq = appendEvent(sessionId, event);
      bus.publish(sessionId, { ...event, seq, ts: Date.now() });
    };

    const unsub = queue.onSession(sessionId, (eventName, entry) => {
      if (eventName === 'start') emit({ type: 'agent_start', name: entry.agentName, sessionId });
      if (eventName === 'complete') {
        emit({ type: 'agent_complete', name: entry.agentName, sessionId, tokensUsed: entry.tokensUsed });
        if (entry.tokensUsed) tm.track(sessionId, entry.agentName, entry.phase || 'unknown', entry.tokensUsed);
      }
      if (eventName === 'failed') emit({ type: 'error', message: entry.error || `agent ${entry.agentName} failed` });
    });

    const phases = pickPhases(mode);
    const autoModeResolved = !!config?.auto_mode?.enabled;
    const resumeGoal = message || '';
    const ctx = { goal: resumeGoal, message: resumeGoal, target: resumeGoal, mode, autoMode: autoModeResolved, codingModeOverride: codingMode || null };
    for (const p of phases) {
      p.run = wrapWithCtx(p.run, ctx);
    }

    let assistantContent = '';
    const onTokenInterceptor = (event) => {
      if (event.type === 'token' && event.source === 'content') assistantContent += event.content;
      emit(event);
    };

    const orch = new Orchestrator({
      phases, sessionId, projectRoot, config,
      emit: onTokenInterceptor,
      abortSignal: abortController.signal,
      autoMode: autoModeResolved,
    });

    const activeEntry = this.active.get(sessionId);

    try {
      emit({ type: 'phase', name: 'resume', status: 'in_progress' });
      const result = await orch.run({ resume: true });
      const summary = formatSummary(mode, result.artifacts);
      if (summary) {
        assistantContent += (assistantContent ? '\n\n' : '') + summary;
      }
      updateLastMessage(sessionId, { content: assistantContent });

      if (activeEntry) activeEntry.status = 'complete';
      clearCheckpoint(projectRoot, sessionId);
      emit({ type: '__done', status: 'complete' });
    } catch (err) {
      const status = err.code === 'ABORTED' ? 'aborted' : 'failed';
      log.error('resume run failed', { error: err.message, mode, sessionId });
      emit({ type: 'error', message: err.message });
      if (activeEntry) {
        activeEntry.status = status;
        activeEntry.error = err.message;
      }
      emit({ type: '__done', status, error: err.message });
    } finally {
      unsub();
      clearSteerQueue(sessionId);
      setTimeout(() => {
        if (this.active.get(sessionId) === activeEntry) {
          this.active.delete(sessionId);
        }
      }, 60000);
      this._cleanupTimers.set(sessionId, setTimeout(() => {
        this._cleanupTimers.delete(sessionId);
        bus.cleanup(sessionId);
      }, 30000));
    }
  }
}

export function getRunner() {
  if (!globalThis.__openforgePipelineRunner) {
    globalThis.__openforgePipelineRunner = new PipelineRunner();
  }
  return globalThis.__openforgePipelineRunner;
}
