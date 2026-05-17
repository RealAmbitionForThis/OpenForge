'use client';

import { TIMING, SSE_MARKERS } from './constants/timing.js';

export class SSEWatchdog {
  constructor(onDead, deadMs = TIMING.SSE_DEAD_THRESHOLD_MS) {
    this.lastDataAt = Date.now();
    this.deadMs = deadMs;
    this.onDead = onDead;
    this.fired = false;
    this.interval = setInterval(() => this._tick(), TIMING.SSE_WATCHDOG_INTERVAL_MS);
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
      try { this.onDead(); }
      catch (e) { console.warn('[SSEWatchdog] onDead callback threw:', e?.message); }
    }
  }
}

function readSSEStream(reader, { onEvent, watchdog }) {
  const decoder = new TextDecoder();
  let buffer = '';
  let stopped = false;
  let lastSeq = 0;

  return (async () => {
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
          if (!line.startsWith(SSE_MARKERS.DATA_PREFIX)) continue;
          const data = line.slice(SSE_MARKERS.DATA_PREFIX.length).trim();
          if (data === SSE_MARKERS.DONE) {
            stopped = true;
            break;
          }
          try {
            const event = JSON.parse(data);
            onEvent(event);
            if (event.seq != null) lastSeq = event.seq;
          } catch {
            // ignore malformed
          }
        }
      }
    } finally {
      if (watchdog) watchdog.stop();
    }
    return lastSeq;
  })();
}

// Legacy: single POST that returns SSE directly (kept for backward compat)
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
  const watchdog = onDead ? new SSEWatchdog(onDead) : null;
  await readSSEStream(reader, { onEvent, watchdog });
}

// New: POST to start pipeline, then GET stream for events
export async function startAndStream({ message, sessionId, mode, codingMode, autoMode, onEvent, onDead, signal, lastSeq = 0 }) {
  // Phase 1: POST to start the pipeline (returns JSON, not SSE)
  const startRes = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sessionId, mode, codingMode, autoMode }),
    signal,
  });
  if (!startRes.ok) {
    const text = await startRes.text().catch(() => '');
    throw new Error(`HTTP ${startRes.status}: ${text || 'start failed'}`);
  }
  // Pipeline started (or already_running) — proceed to stream either way

  // Phase 2: GET the SSE stream
  return connectStream({ sessionId, onEvent, onDead, signal, lastSeq });
}

// Connect to the SSE stream endpoint (used for initial connect and reconnect)
export async function connectStream({ sessionId, onEvent, onDead, signal, lastSeq = 0 }) {
  const streamUrl = `/api/chat/stream?sessionId=${encodeURIComponent(sessionId)}&lastSeq=${lastSeq}`;
  const streamRes = await fetch(streamUrl, { signal });
  if (!streamRes.ok) {
    const text = await streamRes.text().catch(() => '');
    throw new Error(`HTTP ${streamRes.status}: ${text || 'stream failed'}`);
  }
  const reader = streamRes.body.getReader();
  const watchdog = onDead ? new SSEWatchdog(onDead) : null;
  return readSSEStream(reader, { onEvent, watchdog });
}
