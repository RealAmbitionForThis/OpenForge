import { createLogger } from './log.js';
import { defaultConfig } from '../../../../lib/config/defaults.js';
import { QUEUE } from '../constants/index.js';

const log = createLogger('queue');

function genId() {
  return 'job_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

export class AgentQueue {
  constructor() {
    this.queue = [];
    this.running = null;
    this.history = [];
    this.listeners = new Set();
    this.maxHistory = QUEUE.MAX_HISTORY;
    this.paused = false;
    this.config = null;
    this._stallInterval = null;
  }

  // 2x execution_timeout with no completion = something deadlocked. Force-fail
  // the running entry, emit a stall event, advance the queue. Without this,
  // an unhandled rejection inside exec() leaves the queue stuck forever.
  startStallDetection(config) {
    this.config = config || this.config;
    if (this._stallInterval) return;
    this._stallInterval = setInterval(() => this._checkStall(), QUEUE.STALL_CHECK_MS);
    if (typeof this._stallInterval.unref === 'function') this._stallInterval.unref();
  }

  stopStallDetection() {
    if (this._stallInterval) {
      clearInterval(this._stallInterval);
      this._stallInterval = null;
    }
  }

  _checkStall() {
    if (!this.running) return;
    const elapsed = Date.now() - this.running.startedAt;
    const timeout = this.config?.agents?.execution_timeout || defaultConfig.agents.execution_timeout;
    if (elapsed > timeout * 2) {
      this._emit('stall', {
        agent: this.running.agentName,
        sessionId: this.running.sessionId,
        elapsed,
        message: 'Agent exceeded 2x timeout — likely stalled',
      });
      const entry = this.running;
      entry.status = 'failed';
      entry.error = 'Queue stall detected — forced timeout';
      entry.completedAt = Date.now();
      this._archive(entry);
      this.running = null;
      queueMicrotask(() => this._processNext());
    }
  }

  pause(reason = 'paused') {
    if (this.paused) return;
    this.paused = true;
    this._emit('paused', { reason });
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this._emit('resumed', {});
    queueMicrotask(() => this._processNext());
  }

  enqueue(job) {
    if (!job || typeof job.exec !== 'function') {
      throw new Error('AgentQueue.enqueue requires { exec, ... }');
    }
    const entry = {
      id: genId(),
      sessionId: job.sessionId || null,
      agentName: job.agentName || job.agent?.template?.name || 'unknown',
      phase: job.phase || null,
      label: job.label || null,
      status: 'queued',
      enqueuedAt: Date.now(),
      startedAt: null,
      completedAt: null,
      result: null,
      error: null,
      tokensUsed: null,
      exec: job.exec,
    };
    this.queue.push(entry);
    this._emit('enqueue', entry);
    queueMicrotask(() => this._processNext());
    return entry.id;
  }

  async _processNext() {
    if (this.running) return;
    if (this.paused) return;
    if (this.queue.length === 0) return;

    const entry = this.queue.shift();
    this.running = entry;
    entry.status = 'running';
    entry.startedAt = Date.now();
    this._emit('start', entry);

    try {
      const result = await entry.exec();
      entry.status = 'complete';
      entry.completedAt = Date.now();
      entry.result = result;
      entry.tokensUsed = result?.usage || null;
      this._emit('complete', entry);
    } catch (error) {
      entry.status = 'failed';
      entry.completedAt = Date.now();
      entry.error = error?.message || String(error);
      log.error('queue job failed', { id: entry.id, agent: entry.agentName, error: entry.error });
      this._emit('failed', entry);
    } finally {
      this._archive(entry);
      this.running = null;
      queueMicrotask(() => this._processNext());
    }
  }

  _archive(entry) {
    const { exec, ...rest } = entry;
    this.history.push(rest);
    if (this.history.length > this.maxHistory) {
      this.history.splice(0, this.history.length - this.maxHistory);
    }
  }

  getStatus(filter = {}) {
    const matchSession = (e) => !filter.sessionId || e.sessionId === filter.sessionId;
    const running = this.running && matchSession(this.running)
      ? {
          id: this.running.id,
          sessionId: this.running.sessionId,
          agent: this.running.agentName,
          phase: this.running.phase,
          duration: Date.now() - this.running.startedAt,
        }
      : null;
    const queued = this.queue
      .filter(matchSession)
      .map((e) => ({ id: e.id, sessionId: e.sessionId, agent: e.agentName, phase: e.phase }));
    const completedEntries = this.history.filter((e) => matchSession(e) && e.status === 'complete');
    const totalTokens = completedEntries.reduce(
      (sum, e) => sum + (e.tokensUsed?.total_tokens || 0),
      0,
    );
    return {
      running,
      queued,
      completed: completedEntries.length,
      failed: this.history.filter((e) => matchSession(e) && e.status === 'failed').length,
      totalTokens,
    };
  }

  getHistory(filter = {}) {
    return this.history.filter((e) => !filter.sessionId || e.sessionId === filter.sessionId);
  }

  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onSession(sessionId, listener) {
    const wrapped = (event, entry) => {
      if (entry.sessionId === sessionId) listener(event, entry);
    };
    this.listeners.add(wrapped);
    return () => this.listeners.delete(wrapped);
  }

  _emit(event, entry) {
    for (const listener of this.listeners) {
      try {
        listener(event, entry);
      } catch (err) {
        log.warn('queue listener threw', { error: err.message });
      }
    }
  }

  clear() {
    const cancelled = this.queue.length;
    this.queue = [];
    this._emit('cleared', { cancelled });
    return cancelled;
  }

  reset() {
    this.stopStallDetection();
    this.queue = [];
    this.running = null;
    this.history = [];
    this.listeners.clear();
    this.paused = false;
  }
}

export function getQueue() {
  if (!globalThis.__openforgeQueue) {
    globalThis.__openforgeQueue = new AgentQueue();
  }
  return globalThis.__openforgeQueue;
}

export function resetQueue() {
  if (globalThis.__openforgeQueue) {
    globalThis.__openforgeQueue.reset();
  }
}

export const queue = getQueue();
