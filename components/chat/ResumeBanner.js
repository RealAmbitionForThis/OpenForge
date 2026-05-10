'use client';

import { useStore } from '../../lib/store.js';
import { useChatSSE } from '../../hooks/useChatSSE.js';

export function ResumeBanner() {
  const pipelineStatus = useStore((s) => s.pipelineStatus);
  const streamingMessageId = useStore((s) => s.streamingMessageId);
  const { resumeSession } = useChatSSE();

  if (pipelineStatus !== 'interrupted' && pipelineStatus !== 'failed') return null;
  if (streamingMessageId) return null;

  const isFailed = pipelineStatus === 'failed';

  return (
    <div style={{
      padding: '10px 16px',
      background: isFailed ? 'rgba(239,68,68,0.08)' : 'rgba(234,179,8,0.08)',
      borderTop: `1px solid ${isFailed ? 'rgba(239,68,68,0.3)' : 'rgba(234,179,8,0.3)'}`,
      display: 'flex', alignItems: 'center', gap: 12,
    }}>
      <span style={{ color: isFailed ? '#f87171' : '#facc15', fontSize: 13 }}>
        Pipeline {isFailed ? 'failed' : 'was interrupted'}
      </span>
      <button
        onClick={resumeSession}
        style={{
          padding: '6px 16px', borderRadius: 6,
          background: isFailed ? 'rgba(239,68,68,0.15)' : 'rgba(234,179,8,0.15)',
          color: isFailed ? '#f87171' : '#facc15',
          border: `1px solid ${isFailed ? 'rgba(239,68,68,0.4)' : 'rgba(234,179,8,0.4)'}`,
          fontSize: 12, cursor: 'pointer', fontWeight: 500,
        }}
      >
        Resume from checkpoint
      </button>
    </div>
  );
}
