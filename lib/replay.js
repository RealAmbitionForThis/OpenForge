'use client';

import { useStore } from './store.js';
import { handleSSEEventWithSeq } from './sse-handler.js';
import { connectStream } from './sse-client.js';

function batchEvents(events) {
  const batched = [];
  let tokenAccum = null;

  for (const event of events) {
    if (event.type === 'token') {
      if (!tokenAccum) {
        tokenAccum = { ...event };
      } else if (tokenAccum.source === event.source) {
        tokenAccum.content = (tokenAccum.content || '') + (event.content || '');
        tokenAccum.seq = event.seq;
      } else {
        batched.push(tokenAccum);
        tokenAccum = { ...event };
      }
    } else if (event.type === 'council_token') {
      if (tokenAccum && tokenAccum.type === 'council_token' && tokenAccum.agent === event.agent) {
        tokenAccum.content = (tokenAccum.content || '') + (event.content || '');
        tokenAccum.seq = event.seq;
      } else {
        if (tokenAccum) batched.push(tokenAccum);
        tokenAccum = { ...event };
      }
    } else {
      if (tokenAccum) {
        batched.push(tokenAccum);
        tokenAccum = null;
      }
      batched.push(event);
    }
  }
  if (tokenAccum) batched.push(tokenAccum);
  return batched;
}

export async function replaySession(sessionId, { signal } = {}) {
  const store = useStore.getState();

  store.setReplaying(true);
  useStore.setState({ lastProcessedSeq: -1 });

  try {
    // Fetch all NDJSON events from the server
    const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/events`, { signal });
    if (!res.ok) return false;

    const text = await res.text();
    const lines = text.split('\n').filter((l) => l.trim());
    const events = [];
    for (const line of lines) {
      try {
        events.push(JSON.parse(line));
      } catch {
        // skip malformed
      }
    }

    if (events.length === 0) return false;

    // Batch token events to avoid thousands of re-renders
    const batched = batchEvents(events);

    // Replay through the seq-aware handler
    for (const event of batched) {
      handleSSEEventWithSeq(event);
    }

    // Check pipeline status
    const statusRes = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/status`, { signal });
    if (!statusRes.ok) return true;

    const status = await statusRes.json();
    useStore.setState({ pipelineStatus: status.status });

    // If pipeline is still running, connect live SSE for catch-up
    if (status.status === 'running') {
      const lastSeq = useStore.getState().lastProcessedSeq;
      connectStream({
        sessionId,
        onEvent: handleSSEEventWithSeq,
        signal,
        lastSeq,
        onDead: () => useStore.getState().setConnectionLost?.(true),
      }).then(() => {
        useStore.setState({ pipelineStatus: 'complete' });
      }).catch(() => {});
    }

    return true;
  } catch (err) {
    if (err.name === 'AbortError') return false;
    console.error('[replay]', err);
    return false;
  } finally {
    store.setReplaying(false);
  }
}
