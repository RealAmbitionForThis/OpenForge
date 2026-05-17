import { Orchestrator, getQueue, getTokenMonitor, createLogger, clearSteerQueue, clearCheckpoint } from '@openforge/agents';
import { loadSession, updateLastMessage, saveSession } from '../sessions/session.js';
import { getProjectRoot } from '../project-root.js';
import { getConfig } from '../config/loader.js';
import { detectAndLearn } from '../learning/runtime.js';
import { initEventLog, appendEvent, stripDoneMarker } from '../sessions/event-log.js';
import { getEventBus } from './event-bus.js';
import { pickPhases, wrapWithCtx, formatSummary } from './phases.js';
import { saveDecisionLog } from '../phases/decision-log.js';
import { EVENT } from '../constants/events.js';
import { TIMING } from '../constants/timing.js';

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

    entry.promise = this._runPipeline({
      sessionId, message, mode, codingMode, autoMode, previousAssistantMsg,
      abortController, isResume: false,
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

    entry.promise = this._runPipeline({
      sessionId, message: message || '', mode: session.mode, codingMode: session.codingMode,
      abortController, isResume: true,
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

  async _runPipeline({ sessionId, message, mode, codingMode, autoMode, previousAssistantMsg, abortController, isResume }) {
    const config = getConfig();
    const projectRoot = getProjectRoot();
    const queue = getQueue();
    const tm = getTokenMonitor();
    const bus = getEventBus();

    if (isResume) {
      stripDoneMarker(sessionId);
    }

    const emit = (event) => {
      const seq = appendEvent(sessionId, event);
      bus.publish(sessionId, { ...event, seq, ts: Date.now() });
    };

    if (!isResume) {
      emit({ type: EVENT.USER_MESSAGE, content: message });
    }

    const unsub = queue.onSession(sessionId, (eventName, entry) => {
      if (eventName === 'start') emit({ type: EVENT.AGENT_START, name: entry.agentName, sessionId });
      if (eventName === 'complete') {
        emit({ type: EVENT.AGENT_COMPLETE, name: entry.agentName, sessionId, tokensUsed: entry.tokensUsed });
        if (entry.tokensUsed) tm.track(sessionId, entry.agentName, entry.phase || 'unknown', entry.tokensUsed);
      }
      if (eventName === 'failed') emit({ type: EVENT.ERROR, message: entry.error || `agent ${entry.agentName} failed` });
    });

    const phases = pickPhases(mode);
    const autoModeResolved = typeof autoMode === 'boolean'
      ? autoMode
      : !!config?.auto_mode?.enabled;
    const goal = message || '';
    const ctx = {
      goal,
      message: goal,
      target: goal,
      mode,
      autoMode: autoModeResolved,
      codingModeOverride: codingMode || null,
    };
    for (const p of phases) {
      p.run = wrapWithCtx(p.run, ctx);
    }

    let assistantContent = '';
    const onTokenInterceptor = (event) => {
      if (event.type === EVENT.TOKEN && event.source === 'content') assistantContent += event.content;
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
      if (isResume) {
        emit({ type: EVENT.PHASE, name: 'resume', status: 'in_progress' });
      } else {
        detectAndLearn({
          userMessage: message,
          previousAssistantMessage: previousAssistantMsg,
          sessionId,
          config,
          projectRoot,
          emit,
        }).catch((err) => log.error('learning pipeline crashed', { error: err.message }));
      }

      const result = await orch.run(isResume ? { resume: true } : undefined);

      if (!isResume) {
        try { saveDecisionLog({ projectRoot, sessionId, artifacts: result.artifacts }); } catch {}
      }

      const summary = formatSummary(mode, result.artifacts);
      if (summary) {
        assistantContent += (assistantContent ? '\n\n' : '') + summary;
      }
      updateLastMessage(sessionId, { content: assistantContent });

      if (activeEntry) activeEntry.status = 'complete';
      clearCheckpoint(projectRoot, sessionId);
      emit({ type: EVENT.DONE, status: 'complete' });
    } catch (err) {
      const status = err.code === 'ABORTED' ? 'aborted' : 'failed';
      log.error('pipeline run failed', { error: err.message, mode, sessionId, isResume });
      emit({ type: EVENT.ERROR, message: err.message });
      if (activeEntry) {
        activeEntry.status = status;
        activeEntry.error = err.message;
      }
      emit({ type: EVENT.DONE, status, error: err.message });
    } finally {
      unsub();
      clearSteerQueue(sessionId);
      setTimeout(() => {
        if (this.active.get(sessionId) === activeEntry) {
          this.active.delete(sessionId);
        }
      }, TIMING.PIPELINE_ACTIVE_MAP_CLEANUP_MS);
      this._cleanupTimers.set(sessionId, setTimeout(() => {
        this._cleanupTimers.delete(sessionId);
        bus.cleanup(sessionId);
      }, TIMING.PIPELINE_BUS_CLEANUP_MS));
    }
  }
}

export function getRunner() {
  if (!globalThis.__openforgePipelineRunner) {
    globalThis.__openforgePipelineRunner = new PipelineRunner();
  }
  return globalThis.__openforgePipelineRunner;
}
