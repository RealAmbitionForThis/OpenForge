'use client';

import { useCallback, useRef } from 'react';
import { useStore } from '../lib/store.js';
import { streamChat } from '../lib/sse-client.js';
import { handleSSEEvent } from '../lib/sse-handler.js';

export function useChatSSE() {
  const sessionId = useStore((s) => s.sessionId);
  const mode = useStore((s) => s.mode);
  const codingMode = useStore((s) => s.codingMode);
  const modeOverriddenBy = useStore((s) => s.modeOverriddenBy);
  const bypassApprovals = useStore((s) => s.bypassApprovals);
  const addMessage = useStore((s) => s.addMessage);
  const finishStreaming = useStore((s) => s.finishStreaming);
  const setConnectionLost = useStore((s) => s.setConnectionLost);
  const abortRef = useRef(null);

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
    addMessage({ role: 'assistant', content: '', toolCalls: [], thinking: '' });

    try {
      setConnectionLost?.(false);
      // Only forward codingMode when the user explicitly chose it. Otherwise
      // omit so the server-side mode-selector agent picks for this run.
      const body = { message: content, sessionId, mode };
      if (modeOverriddenBy === 'user') body.codingMode = codingMode;
      if (bypassApprovals) body.autoMode = true;
      await streamChat({
        url: '/api/chat',
        body,
        signal: controller.signal,
        onEvent: handleSSEEvent,
        onDead: () => setConnectionLost?.(true),
      });
    } catch (err) {
      if (err.name !== 'AbortError') {
        addMessage({ role: 'system', content: `Chat failed: ${err.message}`, isError: true });
      }
    } finally {
      setConnectionLost?.(false);
      finishStreaming();
      abortRef.current = null;
    }
  }, [sessionId, mode, codingMode, modeOverriddenBy, bypassApprovals, addMessage, finishStreaming, setConnectionLost]);

  const abort = useCallback(() => {
    if (abortRef.current) abortRef.current.abort();
  }, []);

  return { sendMessage, abort };
}
