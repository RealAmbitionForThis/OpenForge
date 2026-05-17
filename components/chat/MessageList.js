'use client';

import { useEffect, useRef, useCallback } from 'react';
import { useStore } from '../../lib/store.js';
import { Block } from './Block.js';
import { PhaseHeader } from './PhaseHeader.js';
import { RoundDivider } from './RoundDivider.js';
import { EmptyState } from './EmptyState.js';

const SCROLL_THROTTLE_MS = 100;

export function MessageList() {
  const messages = useStore((s) => s.messages);
  const isReplaying = useStore((s) => s.isReplaying);
  const endRef = useRef(null);
  const containerRef = useRef(null);
  const userScrolledUp = useRef(false);
  const lastScrollAt = useRef(0);
  const pendingScroll = useRef(null);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    userScrolledUp.current = distanceFromBottom > 100;
  }, []);

  useEffect(() => {
    if (isReplaying) return;
    if (userScrolledUp.current || !endRef.current) return;

    const doScroll = () => {
      pendingScroll.current = null;
      if (!endRef.current || userScrolledUp.current) return;
      endRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
      lastScrollAt.current = Date.now();
    };

    const elapsed = Date.now() - lastScrollAt.current;
    if (elapsed >= SCROLL_THROTTLE_MS) {
      doScroll();
    } else if (pendingScroll.current == null) {
      pendingScroll.current = setTimeout(doScroll, SCROLL_THROTTLE_MS - elapsed);
    }
  }, [messages, isReplaying]);

  useEffect(() => () => {
    if (pendingScroll.current != null) clearTimeout(pendingScroll.current);
  }, []);

  if (messages.length === 0) {
    return <EmptyState />;
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      style={{
        flex: 1,
        overflow: 'auto',
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        willChange: 'transform',
      }}
    >
      {messages.map((msg) => {
        const type = msg.type || msg.role;
        switch (type) {
          case 'phase':
            return <PhaseHeader key={msg.id} entry={msg} />;
          case 'round_divider':
            return <RoundDivider key={msg.id} round={msg.round} />;
          default:
            return <Block key={msg.id} block={msg} />;
        }
      })}
      <div ref={endRef} />
    </div>
  );
}
