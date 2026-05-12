'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { MessageList } from '../../components/chat/MessageList.js';
import { InputBar } from '../../components/chat/InputBar.js';
import { PhaseBanner } from '../../components/chat/PhaseBanner.js';
import { ModelSelector } from '../../components/chat/ModelSelector.js';
import { ArtifactPanel } from '../../components/artifact/ArtifactPanel.js';
import { ResumeBanner } from '../../components/chat/ResumeBanner.js';
import { useStore } from '../../lib/store.js';
import { getActiveSessionId } from '../../lib/active-session.js';
import { replaySession } from '../../lib/replay.js';

function ChatContent() {
  const sessionId = useStore((s) => s.sessionId);
  const messages = useStore((s) => s.messages);
  const setSession = useStore((s) => s.setSession);
  const setPipelineStatus = useStore((s) => s.setPipelineStatus);
  const reset = useStore((s) => s.reset);
  const searchParams = useSearchParams();

  useEffect(() => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    // Case 1: Store already has this session loaded with messages (SPA nav back)
    if (sessionId && messages.length > 0) {
      const urlSessionId = searchParams?.get('sessionId');
      if (urlSessionId && urlSessionId !== sessionId) {
        // fall through to load the new session
      } else {
        return;
      }
    }

    let cancelled = false;
    (async () => {
      try {
        const urlSessionId = searchParams?.get('sessionId');
        const targetId = urlSessionId || getActiveSessionId();

        if (targetId) {
          if (sessionId && targetId !== sessionId) {
            reset();
          }

          const sessionRes = await fetch(`/api/sessions/${encodeURIComponent(targetId)}`).catch(() => null);
          if (cancelled) return;
          const session = sessionRes?.ok ? await sessionRes.json() : null;

          if (session) {
            setSession({ ...session, messages: [] });
            if (session.hasCheckpoint) setPipelineStatus('interrupted');
            const restored = await replaySession(targetId, {
              signal: cancelled ? AbortSignal.abort() : undefined,
            });

            if (!cancelled && !restored) {
              setSession(session);
              if (session.hasCheckpoint) setPipelineStatus('interrupted');
            }
            return;
          }
        }

        const list = await fetch('/api/sessions').then((r) => r.json()).catch(() => ({ sessions: [] }));
        if (cancelled) return;
        if (list.sessions && list.sessions.length > 0) {
          const id = list.sessions[0].id;
          const session = await fetch(`/api/sessions/${id}`).then((r) => r.json()).catch(() => null);
          if (!cancelled && session) {
            setSession({ ...session, messages: [] });
            if (session.hasCheckpoint) setPipelineStatus('interrupted');
            const restored = await replaySession(id);
            if (!cancelled && !restored) {
              setSession(session);
              if (session.hasCheckpoint) setPipelineStatus('interrupted');
            }
          }
          return;
        }
        const created = await fetch('/api/sessions', { method: 'POST' }).then((r) => r.json()).catch(() => null);
        if (!cancelled && created) setSession(created);
      } catch (err) {
        console.error('[chat init]', err);
      }
    })();
    return () => { cancelled = true; };
  }, [searchParams]);

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <ModelSelector />
        <PhaseBanner />
        <MessageList />
        <ResumeBanner />
        <InputBar />
      </div>
      <ArtifactPanel />
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense>
      <ChatContent />
    </Suspense>
  );
}
