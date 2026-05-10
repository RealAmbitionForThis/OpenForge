class PipelineEventBus {
  constructor() {
    this.sessions = new Map();
  }

  subscribe(sessionId, listener) {
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, new Set());
    }
    const listeners = this.sessions.get(sessionId);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) this.sessions.delete(sessionId);
    };
  }

  publish(sessionId, event) {
    const listeners = this.sessions.get(sessionId);
    if (!listeners) return;
    for (const listener of listeners) {
      try {
        listener(event);
      } catch {
        // don't let a bad listener break the pipeline
      }
    }
  }

  cleanup(sessionId) {
    this.sessions.delete(sessionId);
  }

  subscriberCount(sessionId) {
    const listeners = this.sessions.get(sessionId);
    return listeners ? listeners.size : 0;
  }
}

export function getEventBus() {
  if (!globalThis.__openforgePipelineEventBus) {
    globalThis.__openforgePipelineEventBus = new PipelineEventBus();
  }
  return globalThis.__openforgePipelineEventBus;
}
