import { createLogger } from './log.js';
import { defaultConfig } from '../../../../lib/config/defaults.js';
import { MONITOR } from '../constants/index.js';

const log = createLogger('monitor');

// Single primitive for any long-running operation: timeout, stall detection,
// child-process tracking, abort signal, progress reporting. Wraps an async fn
// and races it against a deadline. Inner ops register child processes so a
// timeout can SIGTERM/SIGKILL the whole tree, not just abort the JS promise.
export class MonitoredOperation {
  constructor(name, options = {}) {
    if (!name) throw new Error('MonitoredOperation requires a name');
    this.name = name;
    this.timeout = options.timeout ?? defaultConfig.agents.execution_timeout;
    this.pollInterval = options.pollInterval || null;
    this.pollFn = options.pollFn || null;
    this.onProgress = options.onProgress || null;
    this.onTimeout = options.onTimeout || null;
    this.onStall = options.onStall || null;
    this.stallThreshold = options.stallThreshold || null;
    this.parent = options.parent || null;
    this.metadata = options.metadata || {};
    this.abortController = new AbortController();
    if (options.signal) {
      if (options.signal.aborted) this.abortController.abort();
      else options.signal.addEventListener('abort', () => this.abortController.abort(), { once: true });
    }
    this.startedAt = null;
    this.lastProgressAt = null;
    this.status = 'pending';
    this.childProcesses = [];
    this.children = [];
    this.lastDetail = null;
    this.error = null;
    this._timers = [];
  }

  async run(fn) {
    this.startedAt = Date.now();
    this.lastProgressAt = this.startedAt;
    this.status = 'running';
    if (this.parent) this.parent.children.push(this);

    const stallChecker = this.stallThreshold ? this._startStallChecker() : null;
    const poller = this.pollInterval && this.pollFn ? this._startPoller() : null;

    this._startTimeoutNotifier();

    try {
      const result = await fn(this);
      this.status = 'complete';
      return result;
    } catch (err) {
      if (this.abortController.signal.aborted) {
        this.status = 'aborted';
        this.error = err.message;
      } else {
        this.status = 'error';
        this.error = err.message;
      }
      throw err;
    } finally {
      if (stallChecker) clearInterval(stallChecker);
      if (poller) clearInterval(poller);
      for (const t of this._timers) clearTimeout(t);
      this._timers = [];
    }
  }

  reportProgress(detail) {
    this.lastProgressAt = Date.now();
    this.lastDetail = detail || null;
    if (this.onProgress) {
      try { this.onProgress(detail, this.elapsed(), this); }
      catch (e) { log.warn('onProgress callback threw', { op: this.name, err: e.message }); }
    }
  }

  trackChild(proc) {
    if (proc) this.childProcesses.push(proc);
  }

  abort() {
    this.abortController.abort();
    this._killChildren();
    if (this.status === 'running' || this.status === 'pending') {
      this.status = 'aborted';
    }
  }

  elapsed() {
    if (!this.startedAt) return 0;
    return Date.now() - this.startedAt;
  }

  signal() {
    return this.abortController.signal;
  }

  _isTimeoutError(err) {
    return err && typeof err.message === 'string' && err.message.includes('timed out after');
  }

  _startTimeoutNotifier() {
    if (!this.timeout || this.timeout <= 0) return;
    const t = setTimeout(() => {
      log.warn('operation exceeded expected duration — still running', {
        name: this.name, timeout: this.timeout, elapsed: this.elapsed(),
      });
      if (this.onTimeout) {
        try { this.onTimeout(this); }
        catch (e) { log.warn('onTimeout callback threw', { op: this.name, err: e.message }); }
      }
    }, this.timeout);
    if (typeof t.unref === 'function') t.unref();
    this._timers.push(t);
  }

  _startStallChecker() {
    // Floor at 25ms so unit tests with short thresholds (50ms+) catch the
    // stall during their wait. Real callers use thresholds in seconds where
    // the upper-bound (5s) check cadence dominates.
    const interval = Math.max(25, Math.min(Math.floor(this.stallThreshold / 2), 5000));
    return setInterval(() => {
      const sinceLastProgress = Date.now() - this.lastProgressAt;
      if (sinceLastProgress > this.stallThreshold && this.onStall) {
        try { this.onStall(sinceLastProgress, this); }
        catch (e) { log.warn('onStall callback threw', { op: this.name, err: e.message }); }
      }
    }, interval);
  }

  _startPoller() {
    return setInterval(async () => {
      try {
        const result = await this.pollFn(this);
        if (result) this.reportProgress(result);
      } catch (e) {
        log.warn('pollFn threw', { op: this.name, err: e.message });
      }
    }, this.pollInterval);
  }

  _killChildren() {
    for (const proc of this.childProcesses) {
      if (!proc || proc.killed) continue;
      // Process may already be dead — silent catch is intentional.
      try { proc.kill('SIGTERM'); } catch {}
      const t = setTimeout(() => {
        if (!proc.killed) {
          try { proc.kill('SIGKILL'); } catch {}
        }
      }, 3000);
      if (typeof t.unref === 'function') t.unref();
    }
    for (const child of this.children) {
      if (child.status === 'running') child.abort();
    }
  }

  toJSON() {
    return {
      name: this.name,
      status: this.status,
      elapsed: this.elapsed(),
      timeout: this.timeout,
      stallThreshold: this.stallThreshold,
      childProcesses: this.childProcesses.length,
      children: this.children.length,
      lastDetail: this.lastDetail,
      metadata: this.metadata,
      error: this.error,
    };
  }
}

// Process-wide registry of every running MonitoredOperation. The /api/monitor
// endpoint reads this. Listeners get notified on register/complete so the UI
// can update live without polling.
export class OperationRegistry {
  constructor() {
    this.operations = new Map();
    this.history = [];
    this.maxHistory = MONITOR.MAX_HISTORY;
    this.listeners = new Set();
    this._counter = 0;
  }

  register(op) {
    const id = `op_${Date.now().toString(36)}_${(++this._counter).toString(36)}`;
    op._registryId = id;
    this.operations.set(id, op);
    this._emit('registered', op);
    return op;
  }

  complete(op) {
    const id = op?._registryId;
    if (id && this.operations.has(id)) {
      this.operations.delete(id);
      this.history.push({ id, ...op.toJSON(), completedAt: Date.now() });
      if (this.history.length > this.maxHistory) {
        this.history.splice(0, this.history.length - this.maxHistory);
      }
      this._emit('completed', op);
    }
  }

  getActive() {
    const out = [];
    for (const [id, op] of this.operations) {
      out.push({ id, ...op.toJSON() });
    }
    return out;
  }

  getHistory() {
    return [...this.history];
  }

  abortAll() {
    for (const op of this.operations.values()) {
      try { op.abort(); } catch {}
    }
  }

  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _emit(event, op) {
    for (const listener of this.listeners) {
      try { listener(event, op.toJSON()); } catch (err) {
        log.warn('registry listener threw', { error: err.message });
      }
    }
  }

  reset() {
    this.operations.clear();
    this.history = [];
    this.listeners.clear();
  }
}

export function getRegistry() {
  if (!globalThis.__openforgeOpRegistry) {
    globalThis.__openforgeOpRegistry = new OperationRegistry();
  }
  return globalThis.__openforgeOpRegistry;
}

export function resetRegistry() {
  if (globalThis.__openforgeOpRegistry) {
    globalThis.__openforgeOpRegistry.reset();
  }
}

// Convenience: run a function inside a MonitoredOperation registered globally.
// Auto-completes the registry entry on success or failure.
export async function monitored(name, options, fn) {
  const op = new MonitoredOperation(name, options);
  const registry = getRegistry();
  registry.register(op);
  try {
    return await op.run(fn);
  } finally {
    registry.complete(op);
  }
}
