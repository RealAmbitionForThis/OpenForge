import { describe, it, expect, beforeEach } from 'vitest';
import { Council, getMockClient, resetMockClient } from '../src/index.js';

beforeEach(() => {
  process.env.OPENFORGE_TEST_MODE = 'true';
  resetMockClient();
});

const config = { llm: { endpoint: 'http://x' }, agents: {}, council: { max_rounds: 3, stale_threshold: 1 } };

// Simulated agent loader. Each agent returns a parsed result that drives
// the council toward genuine_tradeoff convergence on round 1.
function makeAgentLoader(parsed) {
  return (name) => ({
    template: { name },
    run: async ({ stream, onToken } = {}) => {
      if (stream && onToken) onToken('mock', 'content');
      const p = parsed[name] ?? null;
      return { parsed: p, response: { content: typeof p === 'string' ? p : JSON.stringify(p) } };
    },
  });
}

describe('Auto-mode tradeoff resolver', () => {
  it('runs 3 follow-up agents when council converges on genuine_tradeoff', async () => {
    const events = [];
    const tradeoffEvents = [];

    // All agents return position: 'genuine_tradeoff' so the consensus check
    // converges with reason='genuine_tradeoff'.
    const baseParsed = { position: 'genuine_tradeoff', findings: [], summary: 'Real tradeoff' };
    const loader = makeAgentLoader({
      advocate: baseParsed,
      critic: baseParsed,
      summarizer: 'Round summary: real tradeoff between X and Y',
      'tradeoff-researcher': {
        summary: 'Both paths viable.',
        positionA: { name: 'A', evidence: [{ source: 'mock', claim: 'A works', weight: 'moderate' }] },
        positionB: { name: 'B', evidence: [{ source: 'mock', claim: 'B works', weight: 'moderate' }] },
        knownUnknowns: [],
      },
      'tradeoff-skeptic': {
        againstPositionA: [{ concern: 'A breaks under X', severity: 'important', scenario: 'when X happens' }],
        againstPositionB: [{ concern: 'B breaks under Y', severity: 'important', scenario: 'when Y happens' }],
        researcherCritique: 'evidence weak',
        leastBadPath: 'A',
      },
      'tradeoff-decider': {
        chosen: 'positionA',
        label: 'Path A',
        reasoning: 'Less migration risk than B',
        confidence: 0.7,
        tripwire: 'If migration > 4h, reverse',
        synthesisPlan: null,
      },
    });

    const council = new Council({
      agents: ['advocate', 'critic'],
      artifact: '{}',
      task: 'Pick A or B',
      config,
      sessionId: 'tr1',
      mode: 'auto',
      loadAgent: loader,
      emit: (e) => {
        events.push(e);
        if (e.type?.startsWith('council_tradeoff')) tradeoffEvents.push(e);
      },
    });

    const result = await council.run();

    // Tradeoff resolver fired
    expect(tradeoffEvents.find((e) => e.type === 'council_tradeoff_start')).toBeTruthy();
    expect(tradeoffEvents.find((e) => e.type === 'council_tradeoff_decision')).toBeTruthy();
    // All three agents ran
    const agentStarts = tradeoffEvents.filter((e) => e.type === 'council_tradeoff_agent_start').map((e) => e.agent);
    expect(agentStarts).toEqual(['tradeoff-researcher', 'tradeoff-skeptic', 'tradeoff-decider']);
    // Convergence reason flipped from genuine_tradeoff to auto_resolved_tradeoff
    expect(result.convergence.reason).toBe('auto_resolved_tradeoff');
    // Decision is on the transcript
    expect(result.transcript.tradeoffResolution.decider.chosen).toBe('positionA');
  });

  it('does NOT run resolver in interactive mode — escalates instead', async () => {
    const tradeoffEvents = [];
    const baseParsed = { position: 'genuine_tradeoff', findings: [] };
    const loader = makeAgentLoader({ advocate: baseParsed, critic: baseParsed, summarizer: 'summary' });

    const council = new Council({
      agents: ['advocate', 'critic'],
      artifact: '{}',
      task: 'Pick A or B',
      config,
      sessionId: 'tr2',
      mode: 'interactive',
      loadAgent: loader,
      emit: (e) => {
        if (e.type?.startsWith('council_tradeoff')) tradeoffEvents.push(e);
      },
    });

    const result = await council.run();
    expect(tradeoffEvents).toEqual([]);
    expect(result.convergence.reason).toBe('genuine_tradeoff');
  });
});
