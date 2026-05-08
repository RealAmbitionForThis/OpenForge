'use client';

import { useEffect } from 'react';
import { MessageList } from '../../components/chat/MessageList.js';
import { InputBar } from '../../components/chat/InputBar.js';
import { ArtifactPanel } from '../../components/artifact/ArtifactPanel.js';
import { useStore } from '../../lib/store.js';

export default function ChatPage() {
  const sessionId = useStore((s) => s.sessionId);
  const setSession = useStore((s) => s.setSession);

  useEffect(() => {
    if (sessionId) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await fetch('/api/sessions').then((r) => r.json()).catch(() => ({ sessions: [] }));
        if (cancelled) return;
        if (list.sessions && list.sessions.length > 0) {
          const id = list.sessions[0].id;
          const session = await fetch(`/api/sessions/${id}`).then((r) => r.json()).catch(() => null);
          if (!cancelled && session) setSession(session);
          return;
        }
        const created = await fetch('/api/sessions', { method: 'POST' }).then((r) => r.json()).catch(() => null);
        if (!cancelled && created) setSession(created);
      } catch (err) {
        console.error('[chat init]', err);
      }
    })();
    return () => { cancelled = true; };
  }, [sessionId, setSession]);

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <MessageList />
        <InputBar />
      </div>
      <ArtifactPanel />
    </div>
  );
}
