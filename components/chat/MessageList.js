'use client';

import { useEffect, useRef, useCallback } from 'react';
import { useStore } from '../../lib/store.js';
import { Message } from './Message.js';
import { PhaseHeader } from './PhaseHeader.js';
import { AgentBlock } from './AgentBlock.js';
import { RoundDivider } from './RoundDivider.js';
import { EmptyState } from './EmptyState.js';

export function MessageList() {
  const messages = useStore((s) => s.messages);
  const isReplaying = useStore((s) => s.isReplaying);
  const endRef = useRef(null);
  const containerRef = useRef(null);
  const userScrolledUp = useRef(false);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    userScrolledUp.current = distanceFromBottom > 100;
  }, []);

  useEffect(() => {
    if (isReplaying) return;
    if (!userScrolledUp.current && endRef.current) {
      endRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isReplaying]);

  if (messages.length === 0) {
    return <EmptyState />;
  }

  return (
    <div ref={containerRef} onScroll={handleScroll} style={{ flex: 1, overflow: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {messages.map((msg) => {
        const type = msg.type || msg.role;
        switch (type) {
          case 'phase':
            return <PhaseHeader key={msg.id} entry={msg} />;
          case 'agent':
            return <AgentBlock key={msg.id} agent={msg} />;
          case 'round_divider':
            return <RoundDivider key={msg.id} round={msg.round} />;
          case 'user':
          case 'assistant':
          case 'system':
          default:
            return <Message key={msg.id} message={msg} />;
        }
      })}
      <div ref={endRef} />
    </div>
  );
}
