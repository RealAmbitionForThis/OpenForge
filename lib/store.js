'use client';

import { create } from 'zustand';

export const useStore = create((set) => ({
  sessionId: null,
  sessionTitle: null,
  messages: [],
  mode: 'build',
  codingMode: 'careful',

  isConnected: false,
  modelName: null,
  isTestMode: false,
  activeProfile: null,
  profileDisplayName: null,
  profileMismatch: false,
  autoDetectedProfile: null,

  runningAgent: null,
  queuedCount: 0,
  completedCount: 0,
  failedCount: 0,
  totalTokens: 0,

  expandedToolCalls: {},
  expandedToolGroups: {},
  expandedThinking: {},
  slashPaletteOpen: false,
  slashPaletteFilter: '',
  sidebarOpen: true,
  currentPhase: null,
  streamingMessageId: null,
  currentAgentBlockId: null,

  councilActive: false,
  councilRound: 0,
  councilMembers: [],
  councilSpeaker: null,
  councilStatements: {},
  councilVotes: [],
  councilVerdict: null,
  councilDeadlock: null,
  councilCategories: [],
  councilReason: null,
  councilConvergence: null,
  // Round-by-round transcript: array of { round, agent, position, content }.
  // councilStatements (above) holds the current streaming text for the active
  // speaker; transcript captures the full statement after each turn finishes.
  councilTranscript: [],
  councilSummaries: {},
  // Auto-mode tradeoff resolver state — fires when council converges on a
  // genuine_tradeoff. researcher/skeptic/decider populate as their turns end.
  councilTradeoffActive: false,
  councilTradeoffDispute: null,
  councilTradeoff: { researcher: null, skeptic: null, decider: null },
  reviewComposition: null,

  plan: null,
  planSteps: [],
  findings: [],
  healthScore: null,

  autoModeActive: false,
  // User-facing toggle: when true, the chat sends autoMode=true with each
  // message so the orchestrator skips approval gates and runs hands-free.
  bypassApprovals: false,
  pauseReason: null,
  diffPreviewPending: null,
  lastReportPath: null,
  lastReportContent: null,

  // Right-side artifact panel — auto-switches tab when fresh artifacts arrive.
  artifactPanelOpen: true,
  artifactTab: 'auto',

  // Auto-selected coding mode (LLM via mode-selector agent). User override
  // wins; this is just the model's recommendation surfaced in the plan view.
  autoSelectedMode: null,
  autoSelectedModeReason: null,
  modeOverriddenBy: null,

  visualTesting: null,
  visualTestingActive: false,
  visualScreenshots: [],
  visualReportPath: null,

  // Correction-learning toasts (most-recent first). Capped to 5 in-memory.
  pendingRules: [],
  // Soft-cap warning when learned-rules context exceeds the budget.
  learningContextWarning: null,

  // Monitoring + watchdog state (consumed by StatusBar/OperationPanel/banner).
  pipelineStatus: 'idle',
  isReplaying: false,
  lastProcessedSeq: -1,

  connectionLost: false,
  monitor: { activeOperations: [], memory: null, llm: null, queue: null },
  monitorPanelOpen: false,
  stallNotifications: [],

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
      // Clear all transient pipeline/streaming state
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
  setPhase: (currentPhase) => set({ currentPhase }),
  setSidebar: (sidebarOpen) => set({ sidebarOpen }),
  setPipelineStatus: (pipelineStatus) => set({ pipelineStatus }),
  setReplaying: (isReplaying) => set({ isReplaying }),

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
    completedCount: q.completed || 0,
    failedCount: q.failed || 0,
    totalTokens: q.totalTokens || 0,
  }),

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
    if (source === 'thinking') {
      last.thinking = (last.thinking || '') + content;
    } else {
      last.content = (last.content || '') + content;
      if (last.role === 'assistant') {
        const segs = [...(last.segments || [])];
        const tail = segs[segs.length - 1];
        if (tail && tail.type === 'text') {
          segs[segs.length - 1] = { ...tail, content: (tail.content || '') + content };
        } else {
          segs.push({ type: 'text', content });
        }
        last.segments = segs;
      }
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

  toggleToolCall: (id) => set((s) => ({
    expandedToolCalls: { ...s.expandedToolCalls, [id]: !s.expandedToolCalls[id] },
  })),

  toggleToolGroup: (id) => set((s) => ({
    expandedToolGroups: { ...s.expandedToolGroups, [id]: !s.expandedToolGroups[id] },
  })),

  openSlashPalette: (filter = '') => set({ slashPaletteOpen: true, slashPaletteFilter: filter }),
  closeSlashPalette: () => set({ slashPaletteOpen: false, slashPaletteFilter: '' }),
  setSlashPaletteFilter: (filter) => set({ slashPaletteFilter: filter }),

  toggleThinking: (id) => set((s) => ({
    expandedThinking: { ...s.expandedThinking, [id]: !s.expandedThinking[id] },
  })),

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

  startCouncil: ({ members }) => set({
    councilActive: true, councilRound: 1, councilMembers: members,
    councilSpeaker: null, councilStatements: {}, councilVotes: [], councilVerdict: null, councilDeadlock: null,
    councilTranscript: [], councilSummaries: {},
  }),
  appendCouncilTranscript: (entry) => set((s) => ({
    councilTranscript: [...s.councilTranscript, entry],
  })),
  setCouncilSummary: (round, summary) => set((s) => ({
    councilSummaries: { ...s.councilSummaries, [round]: summary },
  })),

  startCouncilTradeoff: (dispute) => set({
    councilTradeoffActive: true,
    councilTradeoffDispute: dispute || null,
    councilTradeoff: { researcher: null, skeptic: null, decider: null },
  }),
  setCouncilTradeoffAgent: (agent, parsed) => set((s) => ({
    councilTradeoff: { ...s.councilTradeoff, [agent]: parsed },
  })),
  finishCouncilTradeoff: ({ researcher, skeptic, decider }) => set({
    councilTradeoffActive: false,
    councilTradeoff: { researcher, skeptic, decider },
  }),
  setCouncilComposition: ({ categories, members, reason }) => set({
    councilMembers: members || [],
    councilCategories: categories || [],
    councilReason: reason || null,
  }),
  setCouncilConvergence: (conv) => set({ councilConvergence: conv }),
  setReviewComposition: (composition) => set({ reviewComposition: composition }),
  setCouncilSpeaker: (agent, round) => set((s) => ({
    councilSpeaker: agent,
    councilRound: round,
    // Reset the streaming buffer for THIS agent at the start of each turn so
    // round 2's output doesn't get appended to round 1's. Persisted text
    // lives in councilTranscript.
    councilStatements: { ...s.councilStatements, [agent]: '' },
  })),
  appendCouncilStatement: (agent, content) => set((s) => ({
    councilStatements: { ...s.councilStatements, [agent]: (s.councilStatements[agent] || '') + content },
  })),
  addCouncilVote: (vote) => set((s) => ({ councilVotes: [...s.councilVotes, vote] })),
  setCouncilVerdict: (verdict) => set({ councilVerdict: verdict, councilActive: false }),
  setCouncilDeadlock: (d) => set({ councilDeadlock: d }),

  setPlan: (plan) => set({ plan, planSteps: plan?.steps || [] }),
  setFindings: (findings) => set({ findings }),
  setHealthScore: (score) => set({ healthScore: score }),

  setAutoMode: (active, reason = null) => set({ autoModeActive: active, pauseReason: reason }),
  setBypassApprovals: (bypass) => set({ bypassApprovals: !!bypass }),
  toggleBypassApprovals: () => set((s) => ({ bypassApprovals: !s.bypassApprovals })),
  setDiffPreview: (preview) => set({ diffPreviewPending: preview }),

  setReportContent: (content, path) => set({ lastReportContent: content, lastReportPath: path, artifactTab: 'report' }),
  toggleArtifactPanel: () => set((s) => ({ artifactPanelOpen: !s.artifactPanelOpen })),
  setArtifactTab: (tab) => set({ artifactTab: tab }),

  setAutoSelectedMode: ({ mode, reason }) => set({ autoSelectedMode: mode, autoSelectedModeReason: reason, modeOverriddenBy: null }),
  setCodingModeManual: (codingMode) => set({ codingMode, modeOverriddenBy: 'user' }),

  pushPendingRule: (entry) => set((s) => ({
    pendingRules: [entry, ...s.pendingRules.filter((p) => p.rule !== entry.rule)].slice(0, 5),
  })),
  resolvePendingRule: (rule, status) => set((s) => ({
    pendingRules: s.pendingRules.map((p) => p.rule === rule ? { ...p, status } : p),
  })),
  removePendingRule: (rule) => set((s) => ({
    pendingRules: s.pendingRules.filter((p) => p.rule !== rule),
  })),
  setLearningContextWarning: (warning) => set({ learningContextWarning: warning }),

  setConnectionLost: (lost) => set({ connectionLost: !!lost }),
  setMonitor: (snapshot) => set({ monitor: snapshot }),
  toggleMonitorPanel: () => set((s) => ({ monitorPanelOpen: !s.monitorPanelOpen })),
  pushStallNotification: (notif) => set((s) => ({
    stallNotifications: [{ id: `stall_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, ...notif }, ...s.stallNotifications].slice(0, 5),
  })),
  removeStallNotification: (id) => set((s) => ({
    stallNotifications: s.stallNotifications.filter((n) => n.id !== id),
  })),

  startVisualTesting: () => set({ visualTestingActive: true, visualScreenshots: [], visualTesting: null }),
  visualTestingSkipped: (reason) => set({ visualTestingActive: false, visualTesting: { skipped: true, reason } }),
  addVisualScreenshot: (entry) => set((s) => ({ visualScreenshots: [...s.visualScreenshots, entry] })),
  finishVisualTesting: (summary) => set({ visualTestingActive: false, visualTesting: summary, visualReportPath: summary?.reportPath || null }),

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

  addAgentBlock: ({ name, label, color, role }) => set((s) => {
    const id = `agent_${name}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const block = {
      id, type: 'agent', name, label: label || name, color: color || '#6366f1',
      role: role || name, content: '', thinking: '', toolCalls: [], segments: [], status: 'streaming',
    };
    return {
      messages: [...s.messages, block],
      streamingMessageId: id,
      currentAgentBlockId: id,
    };
  }),

  appendToCurrentAgentContent: (content) => set((s) => {
    const idx = s.currentAgentBlockId
      ? s.messages.findIndex((m) => m.id === s.currentAgentBlockId)
      : -1;
    if (idx === -1) return s;
    const msgs = [...s.messages];
    const block = { ...msgs[idx] };
    block.content = (block.content || '') + content;
    const segs = [...(block.segments || [])];
    const tail = segs[segs.length - 1];
    if (tail && tail.type === 'text') {
      segs[segs.length - 1] = { ...tail, content: (tail.content || '') + content };
    } else {
      segs.push({ type: 'text', content });
    }
    block.segments = segs;
    msgs[idx] = block;
    return { messages: msgs };
  }),

  appendToCurrentAgentThinking: (content) => set((s) => {
    const idx = s.currentAgentBlockId
      ? s.messages.findIndex((m) => m.id === s.currentAgentBlockId)
      : -1;
    if (idx === -1) return s;
    const msgs = [...s.messages];
    msgs[idx] = { ...msgs[idx], thinking: (msgs[idx].thinking || '') + content };
    return { messages: msgs };
  }),

  completeCurrentAgent: () => set((s) => {
    if (!s.currentAgentBlockId) return s;
    const idx = s.messages.findIndex((m) => m.id === s.currentAgentBlockId);
    if (idx === -1) return { currentAgentBlockId: null };
    const msgs = [...s.messages];
    msgs[idx] = { ...msgs[idx], status: 'complete' };
    return { messages: msgs, currentAgentBlockId: null };
  }),

  addToolCallToCurrentAgent: (toolCall) => set((s) => {
    const idx = s.currentAgentBlockId
      ? s.messages.findIndex((m) => m.id === s.currentAgentBlockId)
      : -1;
    if (idx === -1) return s;
    const msgs = [...s.messages];
    const block = { ...msgs[idx] };
    block.toolCalls = [...(block.toolCalls || []), { ...toolCall, status: 'running', startedAt: Date.now() }];
    block.segments = [...(block.segments || []), { type: 'tool', id: toolCall.id }];
    msgs[idx] = block;
    return { messages: msgs };
  }),

  completeToolCallOnCurrentAgent: ({ id, ok, result, durationMs }) => set((s) => {
    const blockIdx = s.currentAgentBlockId
      ? s.messages.findIndex((m) => m.id === s.currentAgentBlockId)
      : -1;
    if (blockIdx === -1) return s;
    const msgs = [...s.messages];
    const block = { ...msgs[blockIdx] };
    const status = ok === false ? 'failed' : 'complete';
    block.toolCalls = (block.toolCalls || []).map((tc) =>
      tc.id === id ? { ...tc, status, result, duration: durationMs ?? (Date.now() - tc.startedAt) } : tc
    );
    msgs[blockIdx] = block;
    return { messages: msgs };
  }),

  addRoundDivider: (round) => set((s) => {
    const id = `round_${round}_${Date.now()}`;
    return { messages: [...s.messages, { id, type: 'round_divider', round }] };
  }),

  resetStreamingState: () => set({ streamingMessageId: null, currentAgentBlockId: null, lastProcessedSeq: -1 }),

  reset: () => set({
    messages: [], plan: null, planSteps: [], findings: [], healthScore: null,
    councilActive: false, councilVotes: [], councilStatements: {}, councilVerdict: null,
    streamingMessageId: null, currentPhase: null, currentAgentBlockId: null,
    pipelineStatus: 'idle', lastProcessedSeq: -1,
    councilTranscript: [], councilSummaries: {}, councilDeadlock: null,
    councilConvergence: null, councilTradeoffActive: false, councilTradeoff: { researcher: null, skeptic: null, decider: null },
  }),
}));

// Dev-only window handle so smoke-test scripts can drive the store directly
// without round-tripping through SSE. Production builds tree-shake guard.
if (typeof window !== 'undefined') {
  window.__OPENFORGE_STORE__ = useStore;
}
