function addToBucket(buckets, key, prompt, completion, total) {
  if (!buckets[key]) buckets[key] = { prompt: 0, completion: 0, total: 0, agentCount: 0 };
  buckets[key].prompt += prompt;
  buckets[key].completion += completion;
  buckets[key].total += total;
  buckets[key].agentCount += 1;
}

export class TokenMonitor {
  constructor() {
    this.sessions = new Map();
  }

  // profileName lets the panel show per-model breakdowns when the user swaps
  // models mid-session (stop llama-server, load different GGUF, set
  // models.active, resume). Optional — older callers omit it.
  track(sessionId, agentName, phase, usage, profileName = null) {
    if (!sessionId) return;
    if (!usage) return;
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, {
        agents: [],
        phases: {},
        profiles: {},
        total: { prompt: 0, completion: 0, total: 0 },
        startedAt: Date.now(),
      });
    }
    const session = this.sessions.get(sessionId);
    const prompt = usage.prompt_tokens || 0;
    const completion = usage.completion_tokens || 0;
    const total = usage.total_tokens || prompt + completion;

    session.agents.push({
      name: agentName,
      phase,
      profile: profileName,
      prompt,
      completion,
      total,
      timestamp: Date.now(),
    });

    addToBucket(session.phases, phase, prompt, completion, total);
    if (profileName) addToBucket(session.profiles, profileName, prompt, completion, total);

    session.total.prompt += prompt;
    session.total.completion += completion;
    session.total.total += total;
  }

  getSessionStats(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    return {
      total: { ...session.total },
      phases: { ...session.phases },
      profiles: { ...(session.profiles || {}) },
      agents: [...session.agents],
      duration: Date.now() - session.startedAt,
      avgTokensPerAgent:
        session.agents.length > 0 ? Math.round(session.total.total / session.agents.length) : 0,
      topConsumers: [...session.agents]
        .sort((a, b) => b.total - a.total)
        .slice(0, 5)
        .map((a) => ({ name: a.name, tokens: a.total })),
    };
  }

  listSessions() {
    return [...this.sessions.keys()];
  }

  reset() {
    this.sessions = new Map();
  }
}

export function getTokenMonitor() {
  if (!globalThis.__openforgeTokenMonitor) {
    globalThis.__openforgeTokenMonitor = new TokenMonitor();
  }
  return globalThis.__openforgeTokenMonitor;
}

export function resetTokenMonitor() {
  if (globalThis.__openforgeTokenMonitor) {
    globalThis.__openforgeTokenMonitor.reset();
  }
}

export const tokenMonitor = getTokenMonitor();
