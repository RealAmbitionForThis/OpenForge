'use client';

import { useEffect, useRef } from 'react';
import { useStore } from '../../lib/store.js';
import { Message } from './Message.js';
import { EmptyState } from './EmptyState.js';

export function MessageList() {
  const messages = useStore((s) => s.messages);
  const endRef = useRef(null);

  useEffect(() => {
    if (endRef.current) {
      endRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages]);

  if (messages.length === 0) {
    return <EmptyState />;
  }

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {messages.map((m) => (
        <Message key={m.id} message={m} />
      ))}
      <div ref={endRef} />
    </div>
  );
}
