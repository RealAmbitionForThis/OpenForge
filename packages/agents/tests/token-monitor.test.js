import { describe, it, expect } from 'vitest';
import './setup.js';
import { TokenMonitor, getTokenMonitor } from '../src/index.js';

describe('TokenMonitor', () => {
  it('aggregates per-agent and per-phase usage', () => {
    const tm = new TokenMonitor();
    tm.track('s1', 'planner', 'plan', { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 });
    tm.track('s1', 'critic', 'review', { prompt_tokens: 200, completion_tokens: 100, total_tokens: 300 });
    const stats = tm.getSessionStats('s1');
    expect(stats.total.total).toBe(450);
    expect(stats.phases.plan.total).toBe(150);
    expect(stats.phases.review.total).toBe(300);
    expect(stats.agents).toHaveLength(2);
  });

  it('returns top consumers sorted by total tokens', () => {
    const tm = new TokenMonitor();
    tm.track('s1', 'a', 'p', { prompt_tokens: 10, completion_tokens: 0, total_tokens: 10 });
    tm.track('s1', 'b', 'p', { prompt_tokens: 100, completion_tokens: 0, total_tokens: 100 });
    tm.track('s1', 'c', 'p', { prompt_tokens: 50, completion_tokens: 0, total_tokens: 50 });
    const stats = tm.getSessionStats('s1');
    expect(stats.topConsumers[0].name).toBe('b');
    expect(stats.topConsumers[1].name).toBe('c');
    expect(stats.topConsumers[2].name).toBe('a');
  });

  it('isolates sessions completely (anti-leak)', () => {
    const tm = new TokenMonitor();
    tm.track('alpha', 'agent1', 'plan', { total_tokens: 100, prompt_tokens: 100, completion_tokens: 0 });
    tm.track('beta', 'agent2', 'plan', { total_tokens: 200, prompt_tokens: 200, completion_tokens: 0 });

    const alphaStats = tm.getSessionStats('alpha');
    const betaStats = tm.getSessionStats('beta');

    expect(alphaStats.total.total).toBe(100);
    expect(betaStats.total.total).toBe(200);
    expect(alphaStats.agents).toHaveLength(1);
    expect(betaStats.agents).toHaveLength(1);
    expect(alphaStats.agents[0].name).toBe('agent1');
    expect(betaStats.agents[0].name).toBe('agent2');
  });

  it('returns null for unknown session', () => {
    const tm = new TokenMonitor();
    expect(tm.getSessionStats('does-not-exist')).toBeNull();
  });

  it('skips when sessionId is null/undefined', () => {
    const tm = new TokenMonitor();
    tm.track(null, 'x', 'p', { total_tokens: 10, prompt_tokens: 10, completion_tokens: 0 });
    tm.track(undefined, 'x', 'p', { total_tokens: 10, prompt_tokens: 10, completion_tokens: 0 });
    expect(tm.listSessions()).toHaveLength(0);
  });

  it('the singleton uses globalThis stash (HMR-safe)', () => {
    const tm1 = getTokenMonitor();
    const tm2 = getTokenMonitor();
    expect(tm1).toBe(tm2);
    expect(globalThis.__openforgeTokenMonitor).toBe(tm1);
  });
});
