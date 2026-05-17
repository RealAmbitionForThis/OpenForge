'use client';

// Sliding-window token-rate tracker. Tokens flow in via SSE as small content
// chunks; we approximate token count by counting whitespace-separated parts of
// the chunk (cheap and close enough for a UI display). The window covers the
// last `WINDOW_MS` and getRate() returns tokens-per-second over that span.

const WINDOW_MS = 1000;

function approxTokenCount(content) {
  if (!content) return 0;
  const parts = content.split(/\s+/).filter(Boolean);
  return Math.max(1, parts.length);
}

class TokenRate {
  constructor() {
    this.samples = [];
    this.callStartedAt = null;
    this.callTokens = 0;
    this.lastCompletedRate = 0;
  }

  startCall(now = Date.now()) {
    this.callStartedAt = now;
    this.callTokens = 0;
    this.samples = [];
  }

  recordContent(content, now = Date.now()) {
    if (this.callStartedAt == null) this.startCall(now);
    const tokens = approxTokenCount(content);
    this.callTokens += tokens;
    this.samples.push({ t: now, tokens });
    this.pruneWindow(now);
  }

  pruneWindow(now = Date.now()) {
    const cutoff = now - WINDOW_MS;
    while (this.samples.length > 0 && this.samples[0].t < cutoff) {
      this.samples.shift();
    }
  }

  getRate(now = Date.now()) {
    this.pruneWindow(now);
    if (this.samples.length === 0) return 0;
    const oldest = this.samples[0].t;
    const span = Math.max(1, now - oldest);
    const sum = this.samples.reduce((s, x) => s + x.tokens, 0);
    return (sum / span) * 1000;
  }

  finishCall(now = Date.now()) {
    if (this.callStartedAt == null) return 0;
    const elapsedMs = Math.max(1, now - this.callStartedAt);
    const avg = (this.callTokens / elapsedMs) * 1000;
    this.lastCompletedRate = avg;
    this.callStartedAt = null;
    this.callTokens = 0;
    this.samples = [];
    return avg;
  }

  getLastCompleted() {
    return this.lastCompletedRate;
  }

  getCallStartedAt() {
    return this.callStartedAt;
  }
}

let instance = null;

export function getTokenRate() {
  if (!instance) instance = new TokenRate();
  return instance;
}
