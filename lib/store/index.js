'use client';
import { create } from 'zustand';
import { createSessionSlice } from './session-slice.js';
import { createPipelineSlice } from './pipeline-slice.js';
import { createAgentSlice } from './agent-slice.js';
import { createCouncilSlice } from './council-slice.js';
import { createUISlice } from './ui-slice.js';

export const useStore = create((...a) => ({
  ...createSessionSlice(...a),
  ...createPipelineSlice(...a),
  ...createAgentSlice(...a),
  ...createCouncilSlice(...a),
  ...createUISlice(...a),
}));

if (typeof window !== 'undefined') {
  window.__OPENFORGE_STORE__ = useStore;
}
