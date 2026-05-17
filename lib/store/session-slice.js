'use client';

export const createSessionSlice = (set) => ({
  sessionId: null,
  sessionTitle: null,
  messages: [],
  mode: 'chat',
  codingMode: 'careful',
  isReplaying: false,
  lastProcessedSeq: -1,
  pipelineStatus: 'idle',

  setSession(session) {
    if (typeof window !== 'undefined') {
      const id = session?.id || null;
      if (id) localStorage.setItem('openforge_active_session_id', id);
      else localStorage.removeItem('openforge_active_session_id');
    }
    set({
      sessionId: session?.id || null,
      sessionTitle: session?.title || null,
      messages: session?.messages || [],
      mode: session?.mode || 'build',
      codingMode: session?.codingMode || 'careful',
      currentPhase: null,
      streamingMessageId: null,
      currentAgentBlockId: null,
      pipelineStatus: 'idle',
      lastProcessedSeq: -1,
      plan: null,
      planSteps: [],
      findings: [],
      healthScore: null,
      councilActive: false,
      councilRound: 0,
      councilMembers: [],
      councilSpeaker: null,
      councilStatements: {},
      councilVotes: [],
      councilVerdict: null,
      councilDeadlock: null,
      councilTranscript: [],
      councilSummaries: {},
      councilConvergence: null,
      councilTradeoffActive: false,
      councilTradeoff: { researcher: null, skeptic: null, decider: null },
      runningAgent: null,
      completedCount: 0,
      failedCount: 0,
      totalTokens: 0,
      promptTokens: 0,
      completionTokens: 0,
      pipelineStartedAt: null,
      autoModeActive: false,
      pauseReason: null,
      diffPreviewPending: null,
      lastReportContent: null,
      lastReportPath: null,
      autoSelectedMode: null,
      autoSelectedModeReason: null,
      modeOverriddenBy: null,
      stallNotifications: [],
      connectionLost: false,
    });
  },

  setMode: (mode) => set({ mode }),
  setCodingMode: (codingMode) => set({ codingMode }),
  setPipelineStatus: (pipelineStatus) => set({ pipelineStatus }),
  setReplaying: (isReplaying) => set({ isReplaying }),

  addMessage: (msg) => set((s) => {
    const id = msg.id || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const withSegments = msg.role === 'assistant' && !msg.segments
      ? { ...msg, id, segments: [] }
      : { ...msg, id };
    const next = [...s.messages, withSegments];
    return { messages: next, streamingMessageId: msg.role === 'assistant' ? id : s.streamingMessageId };
  }),

  appendToLastMessage: (content, source = 'content') => set((s) => {
    if (s.messages.length === 0) return s;
    const msgs = [...s.messages];
    const last = { ...msgs[msgs.length - 1] };
    const segType = source === 'thinking' ? 'thinking' : 'text';
    if (source !== 'thinking') {
      last.content = (last.content || '') + content;
    }
    if (last.role === 'assistant') {
      const segs = [...(last.segments || [])];
      const tail = segs[segs.length - 1];
      if (tail && tail.type === segType) {
        segs[segs.length - 1] = { ...tail, content: (tail.content || '') + content };
      } else {
        segs.push({ type: segType, content });
      }
      last.segments = segs;
    }
    msgs[msgs.length - 1] = last;
    return { messages: msgs };
  }),

  updateLastMessage: (updates) => set((s) => {
    if (s.messages.length === 0) return s;
    const msgs = [...s.messages];
    msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], ...updates };
    return { messages: msgs };
  }),

  finishStreaming: () => set({ streamingMessageId: null }),

  resetStreamingState: () => set({ streamingMessageId: null, currentAgentBlockId: null }),

  addPhaseMessage: ({ name, label, status }) => set((s) => {
    const id = `phase_${name}_${Date.now()}`;
    return { messages: [...s.messages, { id, type: 'phase', name, label: label || name, status: status || 'in_progress' }] };
  }),

  updatePhaseStatus: (phaseName, status) => set((s) => {
    const msgs = [...s.messages];
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].type === 'phase' && msgs[i].name === phaseName) {
        msgs[i] = { ...msgs[i], status };
        return { messages: msgs };
      }
    }
    return s;
  }),

  addAgentBlock: ({ name, label, color, role, schema }) => set((s) => {
    const id = `agent_${name}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const block = {
      id, type: 'agent', name, label: label || name, color: color || '#6366f1',
      role: role || name, content: '', toolCalls: [], segments: [], status: 'streaming',
      schema: schema ?? null,
    };
    return {
      messages: [...s.messages, block],
      streamingMessageId: id,
      currentAgentBlockId: id,
    };
  }),

  completeCurrentAgent: () => set((s) => {
    if (!s.currentAgentBlockId) return s;
    const idx = s.messages.findIndex((m) => m.id === s.currentAgentBlockId);
    if (idx === -1) return { currentAgentBlockId: null };
    const msgs = [...s.messages];
    msgs[idx] = { ...msgs[idx], status: 'complete' };
    return { messages: msgs, currentAgentBlockId: null };
  }),

  addRoundDivider: (round) => set((s) => {
    const id = `round_${round}_${Date.now()}`;
    return { messages: [...s.messages, { id, type: 'round_divider', round }] };
  }),

  reset: () => set({
    messages: [], plan: null, planSteps: [], findings: [], healthScore: null,
    councilActive: false, councilVotes: [], councilStatements: {}, councilThinking: {}, expandedCouncilThinking: {}, councilVerdict: null,
    streamingMessageId: null, currentPhase: null, currentAgentBlockId: null,
    pipelineStatus: 'idle', lastProcessedSeq: -1,
    councilTranscript: [], councilSummaries: {}, councilDeadlock: null,
    councilConvergence: null, councilTradeoffActive: false, councilTradeoff: { researcher: null, skeptic: null, decider: null },
    cleanup: null,
    totalTokens: 0, promptTokens: 0, completionTokens: 0, pipelineStartedAt: null,
    executeStepIndex: 0, executeStepTotal: 0, phaseTokens: {},
  }),
});
