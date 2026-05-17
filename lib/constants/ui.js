export const PHASE_LABELS = {
  understand: 'Understanding codebase',
  plan: 'Planning steps',
  execute: 'Executing changes',
  review: 'Reviewing code',
  council: 'Council debating',
  report: 'Generating report',
  verify: 'Verifying changes',
  cleanup: 'Cleaning up code',
  'cleanup:review': 'Reviewing for issues',
  'cleanup:plan': 'Planning fixes',
  'cleanup:council': 'Council reviewing fixes',
  'cleanup:execute': 'Applying fixes',
};

export const AGENT_COLORS = {
  architect: '#60a5fa',
  planner: '#a78bfa',
  coder: '#6366f1',
  critic: '#f59e0b',
  advocate: '#22c55e',
  attacker: '#ef4444',
  nitpicker: '#f97316',
  consolidator: '#8b5cf6',
  'safety-diff': '#eab308',
  'diff-reviewer': '#14b8a6',
  security: '#ec4899',
  performance: '#06b6d4',
  database: '#a855f7',
  proposer: '#22c55e',
  opposer: '#ef4444',
  economist: '#f97316',
  'risk-analyst': '#eab308',
  pragmatist: '#6366f1',
  synthesizer: '#8b5cf6',
  'mode-selector': '#71717a',
  'task-classifier': '#71717a',
  understand: '#60a5fa',
};

export const FALLBACK_PALETTE = [
  '#f472b6', '#fb923c', '#a3e635', '#2dd4bf',
  '#38bdf8', '#818cf8', '#c084fc', '#fb7185',
];

export const STREAM_FONT_FAMILY = "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, monospace";

export function getAgentColor(name) {
  if (AGENT_COLORS[name]) return AGENT_COLORS[name];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
  }
  return FALLBACK_PALETTE[Math.abs(hash) % FALLBACK_PALETTE.length];
}

export function getAgentLabel(name) {
  if (!name) return 'Agent';
  return name
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
