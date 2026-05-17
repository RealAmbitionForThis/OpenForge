'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useStore } from '../lib/store.js';
import { startAndStream, connectStream } from '../lib/sse-client.js';
import { handleSSEEventWithSeq } from '../lib/sse-handler.js';
import { TIMING } from '../lib/constants/timing.js';
import { clog } from '../lib/client-log.js';

function notifyIfHidden(body) {
  if (typeof document === 'undefined') return;
  if (!document.hidden) return;
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    new Notification('OpenForge', { body, icon: '/favicon.ico' });
  }
  document.title = `✓ OpenForge`;
  const restore = () => {
    document.title = 'OpenForge';
    document.removeEventListener('visibilitychange', restore);
  };
  document.addEventListener('visibilitychange', restore);
}

/**
 * Named reconnect helper — schedules a delayed reconnect when the SSE stream
 * dies mid-pipeline. Does NOT reset streaming state so currentAgentBlockId
 * persists and new tokens append to the correct agent block.
 */
function reconnect(sessionId, controller, setConnectionLost) {
  setConnectionLost?.(true);
  setTimeout(() => {
    if (controller.signal.aborted) return;
    setConnectionLost?.(false);
    const lastSeq = useStore.getState().lastProcessedSeq;
    connectStream({
      sessionId,
      onEvent: handleSSEEventWithSeq,
      signal: controller.signal,
      lastSeq,
      onDead: () => reconnect(sessionId, controller, setConnectionLost),
    }).catch((e) => {
      if (e?.name !== 'AbortError') {
        clog.error('[useChatSSE] reconnect stream error', e?.message);
        setConnectionLost?.(true);
      }
    });
  }, TIMING.SSE_RECONNECT_DELAY_MS);
}

export function useChatSSE() {
  const sessionId = useStore((s) => s.sessionId);
  const sessionTitle = useStore((s) => s.sessionTitle);
  const mode = useStore((s) => s.mode);
  const codingMode = useStore((s) => s.codingMode);
  const modeOverriddenBy = useStore((s) => s.modeOverriddenBy);
  const bypassApprovals = useStore((s) => s.bypassApprovals);
  const addMessage = useStore((s) => s.addMessage);
  const finishStreaming = useStore((s) => s.finishStreaming);
  const resetStreamingState = useStore((s) => s.resetStreamingState);
  const setConnectionLost = useStore((s) => s.setConnectionLost);
  const setPipelineStatus = useStore((s) => s.setPipelineStatus);
  const abortRef = useRef(null);

  // Abort any active stream when switching sessions
  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, [sessionId]);

  const sendMessage = useCallback(async (content) => {
    if (!content?.trim()) return;
    if (!sessionId) {
      addMessage({ role: 'system', content: 'No active session.', isError: true });
      return;
    }

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    addMessage({ role: 'user', content });
    if (!sessionTitle) useStore.setState({ sessionTitle: content.slice(0, 80) });
    if (mode === 'chat') addMessage({ role: 'assistant', content: '' });

    let cleanComplete = false;

    try {
      setConnectionLost?.(false);
      setPipelineStatus('running');

      let activeSessionId = sessionId;
      const body = { message: content, sessionId: activeSessionId, mode };
      if (modeOverriddenBy === 'user') body.codingMode = codingMode;
      if (bypassApprovals) body.autoMode = true;

      const doStream = (sid) => startAndStream({
        ...body,
        sessionId: sid,
        signal: controller.signal,
        onEvent: handleSSEEventWithSeq,
        lastSeq: useStore.getState().lastProcessedSeq,
        onDead: () => reconnect(sid, controller, setConnectionLost),
      });

      try {
        await doStream(activeSessionId);
      } catch (err) {
        if (/session.*not found|HTTP 404/i.test(err.message)) {
          const created = await fetch('/api/sessions', { method: 'POST' }).then((r) => r.json());
          useStore.getState().setSession(created);
          activeSessionId = created.id;
          await doStream(activeSessionId);
        } else {
          throw err;
        }
      }

      cleanComplete = true;
      setPipelineStatus('complete');
      notifyIfHidden('Pipeline complete');
    } catch (err) {
      if (err.name === 'AbortError') {
        cleanComplete = true; // Abort is an intentional termination
      } else {
        clog.error('[useChatSSE] sendMessage error', err?.message);
        addMessage({ role: 'system', content: `Chat failed: ${err.message}`, isError: true });
        setPipelineStatus('failed');
        notifyIfHidden('Pipeline failed');
      }
    } finally {
      setConnectionLost?.(false);
      finishStreaming();
      if (cleanComplete) {
        resetStreamingState();
      }
      abortRef.current = null;
    }
  }, [sessionId, mode, codingMode, modeOverriddenBy, bypassApprovals, addMessage, finishStreaming, resetStreamingState, setConnectionLost, setPipelineStatus, sessionTitle]);

  const resumeSession = useCallback(async () => {
    if (!sessionId) return;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let cleanComplete = false;

    try {
      setConnectionLost?.(false);
      setPipelineStatus('running');

      const startRes = await fetch('/api/chat/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
        signal: controller.signal,
      });
      if (!startRes.ok) {
        const text = await startRes.text().catch(() => '');
        throw new Error(`Resume failed: ${text || startRes.status}`);
      }

      const resumeFromSeq = Math.max(0, useStore.getState().lastProcessedSeq);
      await connectStream({
        sessionId,
        onEvent: handleSSEEventWithSeq,
        signal: controller.signal,
        lastSeq: resumeFromSeq,
        onDead: () => reconnect(sessionId, controller, setConnectionLost),
      });

      cleanComplete = true;
      setPipelineStatus('complete');
      notifyIfHidden('Pipeline complete');
    } catch (err) {
      if (err.name === 'AbortError') {
        cleanComplete = true;
      } else {
        clog.error('[useChatSSE] resumeSession error', err?.message);
        addMessage({ role: 'system', content: `Resume failed: ${err.message}`, isError: true });
        setPipelineStatus('failed');
        notifyIfHidden('Pipeline failed');
      }
    } finally {
      setConnectionLost?.(false);
      finishStreaming();
      if (cleanComplete) {
        resetStreamingState();
      }
      abortRef.current = null;
    }
  }, [sessionId, addMessage, finishStreaming, resetStreamingState, setConnectionLost, setPipelineStatus]);

  const queueSteer = useCallback(async (content) => {
    if (!content?.trim() || !sessionId) return;
    addMessage({ role: 'user', content });
    try {
      await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content, sessionId }),
      });
    } catch (err) {
      clog.error('[useChatSSE] steer error', err?.message);
      addMessage({ role: 'system', content: `Steer failed: ${err.message}`, isError: true });
    }
  }, [sessionId, addMessage]);

  const abort = useCallback(() => {
    if (abortRef.current) abortRef.current.abort();
    if (sessionId) {
      fetch(`/api/sessions/${sessionId}/abort`, { method: 'POST' })
        .catch((e) => clog.error('[useChatSSE] abort POST error', e?.message));
    }
    setPipelineStatus('aborted');
    finishStreaming();
    resetStreamingState();
    abortRef.current = null;
  }, [sessionId, setPipelineStatus, finishStreaming, resetStreamingState]);

  return { sendMessage, resumeSession, abort, queueSteer };
}
