'use client';

import { useStore } from './store.js';
import { handleSSEEventWithSeq } from './sse-handler.js';
import { connectStream } from './sse-client.js';
import { EVENT } from './constants/events.js';
import { clog } from './client-log.js';

/**
 * Batch consecutive token events into single entries to reduce re-renders
 * during replay. Non-token events flush the accumulator immediately.
 */
function batchEvents(events) {
  const batched = [];
  let tokenAccum = null;

  for (const event of events) {
    if (event.type === EVENT.TOKEN || event.type === EVENT.COUNCIL_TOKEN) {
      if (!tokenAccum) {
        tokenAccum = { ...event };
      } else if (
        tokenAccum.type === event.type &&
        tokenAccum.source === event.source &&
        tokenAccum.agent === event.agent
      ) {
        tokenAccum.content = (tokenAccum.content || '') + (event.content || '');
        tokenAccum.seq = event.seq;
      } else {
        batched.push(tokenAccum);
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

/**
 * Clear streaming state left dangling by event replay. Replay sets
 * `streamingMessageId` via past assistant/agent events but emits no terminal
 * event to clear it, so on reload the UI would think the pipeline is still
 * running. Also mark any agent blocks still flagged 'streaming' as complete.
 */
function clearDanglingStreamingState() {
  useStore.setState((s) => ({
    streamingMessageId: null,
    currentAgentBlockId: null,
    messages: s.messages.map((m) =>
      m.status === 'streaming' ? { ...m, status: 'complete' } : m
    ),
  }));
}

/**
 * Resume or replay a session depending on current store state.
 *
 * - Fresh load (lastProcessedSeq === -1): fetch NDJSON events, batch tokens,
 *   replay through handler, check status, connect live SSE if still running.
 * - Reconnect (lastProcessedSeq > -1): skip replay, check status, connect
 *   live stream from lastProcessedSeq.
 *
 * @param {string} sessionId
 * @param {{ signal?: AbortSignal }} options
 * @returns {Promise<boolean>} true if session was successfully resumed/replayed
 */
export async function resumeOrReplay(sessionId, { signal } = {}) {
  const store = useStore.getState();
  const lastProcessedSeq = store.lastProcessedSeq;

  // ─── Reconnect path ───────────────────────────────────────────────────────────
  // Store already has rendered events. Re-fetching would duplicate everything.
  // Just reconnect the live stream from where we left off.
  if (lastProcessedSeq > -1) {
    try {
      const statusRes = await fetch(
        `/api/sessions/${encodeURIComponent(sessionId)}/status`,
        { signal }
      );
      if (!statusRes.ok) return true;

      const status = await statusRes.json();
      useStore.setState({ pipelineStatus: status.status });

      if (status.status === 'running') {
        const lastSeq = useStore.getState().lastProcessedSeq;
        connectStream({
          sessionId,
          onEvent: handleSSEEventWithSeq,
          signal,
          lastSeq,
          onDead: () => useStore.getState().setConnectionLost?.(true),
        })
          .then(() => {
            useStore.setState({ pipelineStatus: 'complete' });
            clearDanglingStreamingState();
          })
          .catch((e) => clog.error('[resume] stream error', e?.message));
      } else {
        clearDanglingStreamingState();
      }

      return true;
    } catch (err) {
      if (err.name === 'AbortError') return false;
      clog.error('[resume] reconnect failed', err?.message);
      return false;
    }
  }

  // ─── Fresh load path ──────────────────────────────────────────────────────────
  store.setReplaying(true);
  useStore.setState({ lastProcessedSeq: -1 });

  try {
    // Fetch all NDJSON events from the server
    const res = await fetch(
      `/api/sessions/${encodeURIComponent(sessionId)}/events`,
      { signal }
    );
    if (!res.ok) return false;

    const text = await res.text();
    const lines = text.split('\n').filter((l) => l.trim());
    const events = [];
    for (const line of lines) {
      try {
        events.push(JSON.parse(line));
      } catch {
        // skip malformed lines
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
    const statusRes = await fetch(
      `/api/sessions/${encodeURIComponent(sessionId)}/status`,
      { signal }
    );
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
      })
        .then(() => {
          useStore.setState({ pipelineStatus: 'complete' });
          clearDanglingStreamingState();
        })
        .catch((e) => clog.error('[resume] stream error', e?.message));
    } else {
      clearDanglingStreamingState();
    }

    return true;
  } catch (err) {
    if (err.name === 'AbortError') return false;
    clog.error('[resume] replay failed', err?.message);
    return false;
  } finally {
    store.setReplaying(false);
  }
}
