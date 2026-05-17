'use client';

export const createPipelineSlice = (set) => ({
  currentPhase: null,
  streamingMessageId: null,
  currentAgentBlockId: null,
  pipelineStartedAt: null,
  executeStepIndex: 0,
  executeStepTotal: 0,
  phaseTokens: {},
  autoModeActive: false,
  bypassApprovals: false,
  pauseReason: null,
  diffPreviewPending: null,
  criticCycle: null,
  currentTokRate: 0,
  lastCompletedTokRate: 0,
  currentAgentStartedAt: null,

  setPhase: (currentPhase) => set({ currentPhase }),
  setExecuteProgress: (index, total) => set({ executeStepIndex: index, executeStepTotal: total }),
  addPhaseTokens: (phase, tokens) => set((s) => ({
    phaseTokens: { ...s.phaseTokens, [phase]: (s.phaseTokens[phase] || 0) + tokens },
  })),
  toggleBypassApprovals: () => set((s) => ({ bypassApprovals: !s.bypassApprovals })),
  setDiffPreview: (preview) => set({ diffPreviewPending: preview }),
  setCriticCycle: (payload) => set({ criticCycle: payload }),
  clearCriticCycle: () => set({ criticCycle: null }),
  setTokRate: ({ current, lastCompleted, callStartedAt }) => set((s) => ({
    currentTokRate: current ?? s.currentTokRate,
    lastCompletedTokRate: lastCompleted ?? s.lastCompletedTokRate,
    currentAgentStartedAt: callStartedAt === undefined ? s.currentAgentStartedAt : callStartedAt,
  })),
});
