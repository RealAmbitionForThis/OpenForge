'use client';

// Browser-side dead-stream detector. If 30s pass without ANY bytes (including
// keepalive comments) the server is unreachable or behind a proxy that broke
// the connection. Caller decides whether to reconnect or surface a banner.
export class SSEWatchdog {
  constructor(onDead, deadMs = 30000) {
    this.lastDataAt = Date.now();
    this.deadMs = deadMs;
    this.onDead = onDead;
    this.fired = false;
    this.interval = setInterval(() => this._tick(), 5000);
  }
  receivedData() {
    this.lastDataAt = Date.now();
    this.fired = false;
  }
  stop() {
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
  }
  _tick() {
    if (this.fired) return;
    if (Date.now() - this.lastDataAt > this.deadMs) {
      this.fired = true;
      try { this.onDead(); } catch {}
    }
  }
}

export async function streamChat({ url, body, signal, onEvent, onDead }) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status}: ${text || 'request failed'}`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let stopped = false;
  const watchdog = onDead ? new SSEWatchdog(onDead) : null;

  try {
    while (!stopped) {
      const { done, value } = await reader.read();
      if (done) break;
      if (watchdog) watchdog.receivedData();
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          stopped = true;
          break;
        }
        try {
          const event = JSON.parse(data);
          onEvent(event);
        } catch {
          // ignore
        }
      }
    }
  } finally {
    if (watchdog) watchdog.stop();
  }
}
