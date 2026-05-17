import { createLogger } from './log.js';
import { HEARTBEAT } from '../constants/index.js';

const log = createLogger('heartbeat');

// Background ping every N seconds independent of active LLM calls. Two
// consecutive failures flip status to down. Single success while down flips
// back to up. UI listens for 'up'/'down' events to gate the queue.
export class LLMHeartbeat {
  constructor({ endpoint, intervalMs = HEARTBEAT.INTERVAL_MS, timeoutMs = HEARTBEAT.TIMEOUT_MS, fetchFn } = {}) {
    if (!endpoint) throw new Error('LLMHeartbeat requires endpoint');
    this.endpoint = endpoint.replace(/\/$/, '');
    this.intervalMs = intervalMs;
    this.timeoutMs = timeoutMs;
    this.fetchFn = fetchFn || globalThis.fetch;
    this.isUp = true;
    this.lastCheckedAt = null;
    this.consecutiveFailures = 0;
    this.listeners = new Set();
    this._interval = null;
  }

  start() {
    if (this._interval) return;
    this._interval = setInterval(() => this.check(), this.intervalMs);
    if (typeof this._interval.unref === 'function') this._interval.unref();
    this.check();
  }

  stop() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
  }

  async check() {
    this.lastCheckedAt = Date.now();
    try {
      const res = await this.fetchFn(`${this.endpoint}/models`, {
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (res.ok) {
        this.consecutiveFailures = 0;
        if (!this.isUp) {
          this.isUp = true;
          this._emit('up');
        }
        return true;
      }
    } catch {
      // network error, treat as failure
    }
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= HEARTBEAT.CONSECUTIVE_FAILURES_TO_FLIP && this.isUp) {
      this.isUp = false;
      this._emit('down');
    }
    return false;
  }

  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _emit(status) {
    for (const listener of this.listeners) {
      try { listener({ status, endpoint: this.endpoint, at: Date.now() }); } catch (err) {
        log.warn('heartbeat listener threw', { error: err.message });
      }
    }
  }

  status() {
    return {
      endpoint: this.endpoint,
      connected: this.isUp,
      lastCheckedAt: this.lastCheckedAt,
      consecutiveFailures: this.consecutiveFailures,
    };
  }
}

export function getHeartbeat() {
  return globalThis.__openforgeHeartbeat || null;
}

export function startHeartbeat(opts) {
  if (globalThis.__openforgeHeartbeat) {
    globalThis.__openforgeHeartbeat.stop();
  }
  const hb = new LLMHeartbeat(opts);
  globalThis.__openforgeHeartbeat = hb;
  hb.start();
  return hb;
}

export function stopHeartbeat() {
  if (globalThis.__openforgeHeartbeat) {
    globalThis.__openforgeHeartbeat.stop();
    globalThis.__openforgeHeartbeat = null;
  }
}
