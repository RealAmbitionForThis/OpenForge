import { createLogger } from './log.js';
import { defaultConfig } from '../../../../lib/config/defaults.js';
import { MEMORY } from '../constants/index.js';

const log = createLogger('memory-monitor');

// Heap watcher. Long sessions accumulate context strings, unreleased buffers,
// unclosed handles. Emit a one-shot warning above thresholdMb; reset when GC
// pulls heap back below 70% of threshold so we can warn again later.
export class MemoryMonitor {
  constructor({ thresholdMb = MEMORY.THRESHOLD_MB, intervalMs = defaultConfig.monitoring.memory_check_interval, onWarning } = {}) {
    this.thresholdBytes = thresholdMb * 1024 * 1024;
    this.intervalMs = intervalMs;
    this.onWarning = onWarning || null;
    this.warned = false;
    this._interval = null;
    this._listeners = new Set();
  }

  start() {
    if (this._interval) return;
    this._interval = setInterval(() => this.check(), this.intervalMs);
    if (typeof this._interval.unref === 'function') this._interval.unref();
  }

  stop() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
  }

  check() {
    const usage = process.memoryUsage();
    if (usage.heapUsed > this.thresholdBytes && !this.warned) {
      this.warned = true;
      const payload = this._payload(usage, 'high');
      if (this.onWarning) {
        try { this.onWarning(payload); }
        catch (e) { log.warn('onWarning callback threw', { err: e.message }); }
      }
      this._emit(payload);
      return payload;
    }
    if (usage.heapUsed < this.thresholdBytes * MEMORY.RECOVERY_FACTOR && this.warned) {
      this.warned = false;
      const payload = this._payload(usage, 'recovered');
      this._emit(payload);
      return payload;
    }
    return null;
  }

  getUsage() {
    const usage = process.memoryUsage();
    return {
      heapUsed: Math.round(usage.heapUsed / 1024 / 1024),
      heapTotal: Math.round(usage.heapTotal / 1024 / 1024),
      rss: Math.round(usage.rss / 1024 / 1024),
      thresholdMb: Math.round(this.thresholdBytes / 1024 / 1024),
      warned: this.warned,
    };
  }

  on(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _payload(usage, kind) {
    return {
      kind,
      heapUsed: Math.round(usage.heapUsed / 1024 / 1024),
      heapTotal: Math.round(usage.heapTotal / 1024 / 1024),
      thresholdMb: Math.round(this.thresholdBytes / 1024 / 1024),
      message:
        kind === 'high'
          ? `Memory usage is high (${Math.round(usage.heapUsed / 1024 / 1024)}MB). Consider starting a new session.`
          : 'Memory usage recovered.',
    };
  }

  _emit(payload) {
    for (const l of this._listeners) {
      try { l(payload); } catch (err) {
        log.warn('memory listener threw', { error: err.message });
      }
    }
  }
}

export function getMemoryMonitor() {
  return globalThis.__openforgeMemoryMonitor || null;
}

export function startMemoryMonitor(opts = {}) {
  if (globalThis.__openforgeMemoryMonitor) {
    globalThis.__openforgeMemoryMonitor.stop();
  }
  const m = new MemoryMonitor(opts);
  globalThis.__openforgeMemoryMonitor = m;
  m.start();
  return m;
}

export function stopMemoryMonitor() {
  if (globalThis.__openforgeMemoryMonitor) {
    globalThis.__openforgeMemoryMonitor.stop();
    globalThis.__openforgeMemoryMonitor = null;
  }
}
