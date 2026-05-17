'use client';

export const createAgentSlice = (set) => ({
  runningAgent: null,
  queuedCount: 0,
  completedCount: 0,
  failedCount: 0,
  totalTokens: 0,
  promptTokens: 0,
  completionTokens: 0,
  isConnected: false,
  modelName: null,
  isTestMode: false,
  activeProfile: null,
  profileDisplayName: null,
  profileMismatch: false,
  autoDetectedProfile: null,

  setHealth: (status) => set({
    isConnected: status.ok,
    modelName: status.model,
    isTestMode: status.testMode,
    activeProfile: status.activeProfile || null,
    profileDisplayName: status.profileDisplayName || null,
    profileMismatch: !!status.profileMismatch,
    autoDetectedProfile: status.autoDetected || null,
  }),

  setQueueStatus: (q) => set({
    runningAgent: q.running,
    queuedCount: q.queued?.length || 0,
    failedCount: q.failed || 0,
  }),

  appendContent: (content, source = 'content') => set((s) => {
    const segType = source === 'thinking' ? 'thinking' : 'text';

    const appendToSegments = (segments) => {
      const segs = [...(segments || [])];
      const tail = segs[segs.length - 1];
      if (tail && tail.type === segType) {
        segs[segs.length - 1] = { ...tail, content: (tail.content || '') + content };
      } else {
        segs.push({ type: segType, content });
      }
      return segs;
    };

    if (s.currentAgentBlockId) {
      const idx = s.messages.findIndex((m) => m.id === s.currentAgentBlockId);
      if (idx === -1) return s;
      const msgs = [...s.messages];
      const block = { ...msgs[idx] };
      if (source !== 'thinking') {
        block.content = (block.content || '') + content;
      }
      block.segments = appendToSegments(block.segments);
      msgs[idx] = block;
      return { messages: msgs };
    }
    if (s.messages.length === 0) return s;
    const msgs = [...s.messages];
    const last = { ...msgs[msgs.length - 1] };
    if (source !== 'thinking') {
      last.content = (last.content || '') + content;
    }
    if (last.role === 'assistant') {
      last.segments = appendToSegments(last.segments);
    }
    msgs[msgs.length - 1] = last;
    return { messages: msgs };
  }),

  addToolCall: (toolCall) => set((s) => {
    if (s.currentAgentBlockId) {
      const idx = s.messages.findIndex((m) => m.id === s.currentAgentBlockId);
      if (idx === -1) return s;
      const msgs = [...s.messages];
      const block = { ...msgs[idx] };
      block.toolCalls = [...(block.toolCalls || []), { ...toolCall, status: 'running', startedAt: Date.now() }];
      block.segments = [...(block.segments || []), { type: 'tool', id: toolCall.id }];
      msgs[idx] = block;
      return { messages: msgs };
    }
    if (s.messages.length === 0) return s;
    const msgs = [...s.messages];
    const last = { ...msgs[msgs.length - 1] };
    last.toolCalls = [...(last.toolCalls || []), { ...toolCall, status: 'running', startedAt: Date.now() }];
    if (last.role === 'assistant') {
      last.segments = [...(last.segments || []), { type: 'tool', id: toolCall.id }];
    }
    msgs[msgs.length - 1] = last;
    return { messages: msgs };
  }),

  completeToolCallById: ({ id, ok, result, durationMs }) => set((s) => {
    const status = ok === false ? 'failed' : 'complete';
    const targetIdx = s.currentAgentBlockId
      ? s.messages.findIndex((m) => m.id === s.currentAgentBlockId)
      : s.messages.length - 1;
    if (targetIdx < 0) return s;
    const msgs = [...s.messages];
    const target = { ...msgs[targetIdx] };
    target.toolCalls = (target.toolCalls || []).map((tc) =>
      tc.id === id ? { ...tc, status, result, duration: durationMs ?? (Date.now() - tc.startedAt) } : tc
    );
    msgs[targetIdx] = target;
    return { messages: msgs };
  }),

  updateToolCallArgsById: ({ id, args }) => set((s) => {
    const targetIdx = s.currentAgentBlockId
      ? s.messages.findIndex((m) => m.id === s.currentAgentBlockId)
      : s.messages.length - 1;
    if (targetIdx < 0) return s;
    const msgs = [...s.messages];
    const target = { ...msgs[targetIdx] };
    target.toolCalls = (target.toolCalls || []).map((tc) =>
      tc.id === id ? { ...tc, args } : tc
    );
    msgs[targetIdx] = target;
    return { messages: msgs };
  }),

  startToolCall: (toolCall) => set((s) => {
    if (s.messages.length === 0) return s;
    const msgs = [...s.messages];
    const last = { ...msgs[msgs.length - 1] };
    last.toolCalls = [...(last.toolCalls || []), {
      ...toolCall,
      status: 'running',
      startedAt: Date.now(),
    }];
    if (last.role === 'assistant') {
      last.segments = [...(last.segments || []), { type: 'tool', id: toolCall.id }];
    }
    msgs[msgs.length - 1] = last;
    return { messages: msgs };
  }),

  completeToolCall: ({ id, ok, result, durationMs }) => set((s) => {
    if (s.messages.length === 0) return s;
    const msgs = [...s.messages];
    const last = { ...msgs[msgs.length - 1] };
    const status = ok === false ? 'failed' : 'complete';
    last.toolCalls = (last.toolCalls || []).map((tc) =>
      tc.id === id ? { ...tc, status, result, duration: durationMs ?? (Date.now() - tc.startedAt) } : tc
    );
    msgs[msgs.length - 1] = last;
    return { messages: msgs };
  }),

  updateToolCallArgs: ({ id, args }) => set((s) => {
    if (s.messages.length === 0) return s;
    const msgs = [...s.messages];
    const last = { ...msgs[msgs.length - 1] };
    last.toolCalls = (last.toolCalls || []).map((tc) =>
      tc.id === id ? { ...tc, args } : tc
    );
    msgs[msgs.length - 1] = last;
    return { messages: msgs };
  }),
});
