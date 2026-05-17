'use client';

export const createCouncilSlice = (set) => ({
  councilActive: false,
  councilRound: 0,
  councilMembers: [],
  councilSpeaker: null,
  councilStatements: {},
  councilThinking: {},
  expandedCouncilThinking: {},
  councilVotes: [],
  councilVerdict: null,
  councilDeadlock: null,
  councilCategories: [],
  councilReason: null,
  councilConvergence: null,
  councilTranscript: [],
  councilSummaries: {},
  councilTradeoffActive: false,
  councilTradeoffDispute: null,
  councilTradeoff: { researcher: null, skeptic: null, decider: null },
  reviewComposition: null,

  startCouncil: ({ members }) => set({
    councilActive: true, councilRound: 1, councilMembers: members,
    councilSpeaker: null, councilStatements: {}, councilThinking: {}, expandedCouncilThinking: {},
    councilVotes: [], councilVerdict: null, councilDeadlock: null,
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
    councilStatements: { ...s.councilStatements, [agent]: '' },
    councilThinking: { ...s.councilThinking, [agent]: '' },
  })),
  appendCouncilStatement: (agent, content) => set((s) => ({
    councilStatements: { ...s.councilStatements, [agent]: (s.councilStatements[agent] || '') + content },
  })),
  appendCouncilThinking: (agent, content) => set((s) => ({
    councilThinking: { ...s.councilThinking, [agent]: (s.councilThinking[agent] || '') + content },
  })),
  toggleCouncilThinking: (agent) => set((s) => ({
    expandedCouncilThinking: { ...s.expandedCouncilThinking, [agent]: !s.expandedCouncilThinking[agent] },
  })),
  addCouncilVote: (vote) => set((s) => ({ councilVotes: [...s.councilVotes, vote] })),
  setCouncilVerdict: (verdict) => set({ councilVerdict: verdict, councilActive: false }),
  setCouncilDeadlock: (d) => set({ councilDeadlock: d }),
});
