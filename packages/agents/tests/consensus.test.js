import { describe, it, expect, beforeEach } from 'vitest';
import './setup.js';
import { Council, checkConsensus, extractPosition, nextRoundSpeakers, getMockClient } from '../src/index.js';

class StubAgent {
  constructor(name, scriptedRounds) {
    this.name = name;
    this.template = { name, schema: 'findings' };
    this.scriptedRounds = scriptedRounds; // array, one entry per call
    this.callCount = 0;
  }
  async run({ task, sessionId, stream, onToken }) {
    const idx = Math.min(this.callCount++, this.scriptedRounds.length - 1);
    const parsed = this.scriptedRounds[idx];
    const content = JSON.stringify(parsed);
    if (stream && onToken) {
      for (let i = 0; i < content.length; i += 16) onToken(content.slice(i, i + 16), 'content');
    }
    return { parsed, response: { content }, agent: this.name };
  }
}

function makeLoadAgent(map) {
  return (name) => map[name] || new StubAgent(name, [{ findings: [] }]);
}

describe('extractPosition', () => {
  it('reads native position field directly', () => {
    const p = extractPosition({ position: 'against', confidence: 0.9, keyPoints: ['a'], newEvidence: ['e'], concessions: [], remainingDisagreement: 'X' });
    expect(p.position).toBe('against');
    expect(p.confidence).toBe(0.9);
  });
  it('falls back to vote → position mapping', () => {
    expect(extractPosition({ vote: 'reject' }).position).toBe('against');
    expect(extractPosition({ vote: 'approve' }).position).toBe('for');
    expect(extractPosition({ vote: 'abstain' }).position).toBe('neutral');
  });
  it('falls back to findings → position derivation', () => {
    expect(extractPosition({ findings: [{ severity: 'critical' }] }).position).toBe('against');
    expect(extractPosition({ findings: [{ severity: 'important' }] }).position).toBe('neutral');
    expect(extractPosition({ findings: [{ severity: 'nit' }] }).position).toBe('for');
  });
});

describe('checkConsensus', () => {
  it('detects unanimous when all agents share a non-neutral position', () => {
    const round = [
      { agent: 'a', position: extractPosition({ position: 'for' }) },
      { agent: 'b', position: extractPosition({ position: 'for' }) },
    ];
    const result = checkConsensus(round);
    expect(result.converged).toBe(true);
    expect(result.reason).toBe('unanimous');
  });

  it('detects genuine_tradeoff when all agents pick that position', () => {
    const round = [
      { agent: 'a', position: extractPosition({ position: 'genuine_tradeoff' }) },
      { agent: 'b', position: extractPosition({ position: 'genuine_tradeoff' }) },
    ];
    const result = checkConsensus(round);
    expect(result.converged).toBe(true);
    expect(result.reason).toBe('genuine_tradeoff');
  });

  it('detects stale when positions and evidence repeat', () => {
    const sameOutput = { position: 'for', newEvidence: ['e'] };
    const r1 = [
      { agent: 'a', position: extractPosition(sameOutput) },
      { agent: 'b', position: extractPosition({ position: 'against', newEvidence: ['e2'] }) },
    ];
    const r2 = [
      { agent: 'a', position: extractPosition(sameOutput) },
      { agent: 'b', position: extractPosition({ position: 'against', newEvidence: ['e2'] }) },
    ];
    const result = checkConsensus(r2, r1);
    expect(result.converged).toBe(true);
    expect(result.reason).toBe('stale');
  });

  it('reports dissenters when not converged', () => {
    const round = [
      { agent: 'a', position: extractPosition({ position: 'for' }) },
      { agent: 'b', position: extractPosition({ position: 'against', remainingDisagreement: 'transactions matter' }) },
      { agent: 'c', position: extractPosition({ position: 'for' }) },
    ];
    const result = checkConsensus(round);
    expect(result.converged).toBe(false);
    expect(result.dissenters).toContain('b');
    expect(result.remainingDispute).toMatch(/transactions/);
  });
});

describe('nextRoundSpeakers (narrowing)', () => {
  it('keeps dissenters and one majority agent', () => {
    const round = [
      { agent: 'a', position: extractPosition({ position: 'for' }) },
      { agent: 'b', position: extractPosition({ position: 'for' }) },
      { agent: 'c', position: extractPosition({ position: 'for' }) },
      { agent: 'd', position: extractPosition({ position: 'against', remainingDisagreement: 'X' }) },
    ];
    const speakers = nextRoundSpeakers(round);
    expect(speakers).toContain('d');
    // At least one majority agent stays in.
    const majority = speakers.filter((s) => ['a', 'b', 'c'].includes(s));
    expect(majority.length).toBeGreaterThanOrEqual(1);
    expect(speakers.length).toBeLessThan(round.length);
  });
});

describe('Council convergence-driven flow', () => {
  beforeEach(() => {
    process.env.OPENFORGE_TEST_MODE = 'true';
    getMockClient().reset();
  });

  it('Test 1: agents that agree immediately converge in round 1', async () => {
    const events = [];
    const council = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'x', task: 't', sessionId: 'c-imm',
      maxRounds: 20,
      loadAgent: makeLoadAgent({
        advocate: new StubAgent('advocate', [{ position: 'for', confidence: 0.9, newEvidence: ['e1'] }]),
        critic: new StubAgent('critic', [{ position: 'for', confidence: 0.8, newEvidence: ['e2'] }]),
      }),
      emit: (e) => events.push(e),
    });
    await council.run();
    expect(council.transcript.rounds.length).toBe(1);
    const conv = events.find((e) => e.type === 'council_convergence');
    expect(conv.converged).toBe(true);
    expect(conv.reason).toBe('unanimous');
  });

  it('Test 2: agents that disagree run past the legacy 3-round limit', async () => {
    const council = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'x', task: 't', sessionId: 'c-debate',
      maxRounds: 20,
      // Each round produces a NEW evidence line, so stale doesn't trigger.
      loadAgent: makeLoadAgent({
        advocate: new StubAgent('advocate', Array.from({ length: 6 }, (_, i) => ({ position: 'for', newEvidence: [`adv-${i}`] }))),
        critic: new StubAgent('critic', Array.from({ length: 6 }, (_, i) => ({ position: 'against', newEvidence: [`crit-${i}`] }))),
      }),
    });
    await council.run();
    expect(council.transcript.rounds.length).toBeGreaterThan(3);
  });

  it('Test 3: stale detection kicks in when agents repeat themselves', async () => {
    const events = [];
    const council = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'x', task: 't', sessionId: 'c-stale',
      maxRounds: 20,
      staleThreshold: 2,
      loadAgent: makeLoadAgent({
        advocate: new StubAgent('advocate', [{ position: 'for', newEvidence: [] }]),
        critic: new StubAgent('critic', [{ position: 'against', newEvidence: [] }]),
      }),
      emit: (e) => events.push(e),
    });
    await council.run();
    const staleConv = events.find((e) => e.type === 'council_convergence' && e.reason === 'stale');
    expect(staleConv).toBeTruthy();
  });

  it('Test 4: hard cap of 20 stops a perpetually-disagreeing debate', async () => {
    const advocateScript = Array.from({ length: 25 }, (_, i) => ({ position: 'for', newEvidence: [`adv-${i}`] }));
    const criticScript = Array.from({ length: 25 }, (_, i) => ({ position: 'against', newEvidence: [`crit-${i}`] }));
    const council = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'x', task: 't', sessionId: 'c-cap',
      maxRounds: 20,
      staleThreshold: 999,
      loadAgent: makeLoadAgent({
        advocate: new StubAgent('advocate', advocateScript),
        critic: new StubAgent('critic', criticScript),
      }),
    });
    await council.run();
    expect(council.transcript.rounds.length).toBe(20);
    expect(council.transcript.convergence?.reason).toBe('hard_cap');
  });

  it('Test 5: narrowing — fewer agents speak in round 2 than round 1', async () => {
    const council = new Council({
      agents: ['a', 'b', 'c', 'd'],
      artifact: 'x', task: 't', sessionId: 'c-narrow',
      maxRounds: 20,
      loadAgent: makeLoadAgent({
        // a, b, c agree (for); d disagrees (against). Each adds new evidence.
        a: new StubAgent('a', Array.from({ length: 5 }, (_, i) => ({ position: 'for', newEvidence: [`a-${i}`] }))),
        b: new StubAgent('b', Array.from({ length: 5 }, (_, i) => ({ position: 'for', newEvidence: [`b-${i}`] }))),
        c: new StubAgent('c', Array.from({ length: 5 }, (_, i) => ({ position: 'for', newEvidence: [`c-${i}`] }))),
        d: new StubAgent('d', Array.from({ length: 5 }, (_, i) => ({ position: 'against', newEvidence: [`d-${i}`], remainingDisagreement: 'concurrency' }))),
      }),
    });
    await council.run();
    if (council.transcript.rounds.length >= 2) {
      const r1Speakers = council.transcript.rounds[0].speakers.length;
      const r2Speakers = council.transcript.rounds[1].speakers.length;
      expect(r2Speakers).toBeLessThan(r1Speakers);
    }
  });

  it('Test 6: concessions accumulate — when all agents concede their objections, consensus is detected', async () => {
    // a starts against, then for in round 2.
    const aScript = [
      { position: 'against', newEvidence: ['concern-1'], remainingDisagreement: 'race risk' },
      { position: 'for', newEvidence: ['conceded-1'], concessions: ['the lock guards it'] },
    ];
    const bScript = [
      { position: 'for', newEvidence: ['e1'] },
      { position: 'for', newEvidence: ['e2'] },
    ];
    const council = new Council({
      agents: ['a', 'b'],
      artifact: 'x', task: 't', sessionId: 'c-concede',
      maxRounds: 20,
      loadAgent: makeLoadAgent({
        a: new StubAgent('a', aScript),
        b: new StubAgent('b', bScript),
      }),
    });
    await council.run();
    expect(council.transcript.convergence?.reason).toBe('unanimous');
  });
});

describe('Conversation past legacy 3-round limit', () => {
  it('Test 7+8: persistent follow_up (different question each round) runs past 3', async () => {
    const { Conversation } = await import('../src/core/conversation.js');
    let answerCount = 0;
    let evalCount = 0;
    const stubA = {
      async run() {
        evalCount++;
        // First 5 evals are follow_up with a NEW question, then satisfied
        if (evalCount > 5) return { parsed: { status: 'satisfied' } };
        return { parsed: { status: 'follow_up', followUp: `q-${evalCount}` } };
      },
    };
    const stubB = {
      async run() { answerCount++; return { response: { content: `answer-${answerCount}` } }; },
    };
    const conv = new Conversation(stubA, stubB, { maxRounds: 20, sessionId: 'conv-persist' });
    const result = await conv.ask('original question');
    expect(result.rounds).toBeGreaterThan(3);
    expect(result.status).toBe('satisfied');
  });
});

describe('Single max_rounds config field', () => {
  it('Test 9: defaultConfig has council.max_rounds and NO nitpick_max_rounds / interrogation_max_rounds', async () => {
    const { defaultConfig } = await import('../../../lib/config/defaults.js');
    expect(defaultConfig.council.max_rounds).toBe(20);
    expect(defaultConfig.council.stale_threshold).toBe(2);
    expect(defaultConfig.review.nitpick_max_rounds).toBeUndefined();
    expect(defaultConfig.review.interrogation_max_rounds).toBeUndefined();
  });
});

describe('UI shows "Round X" without denominator', () => {
  it('Test 10: council page header text does not contain "of 3" or "of N"', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const path = await import('node:path');
    const here = path.dirname(fileURLToPath(import.meta.url));
    const page = readFileSync(path.resolve(here, '../../../app/council/page.js'), 'utf-8');
    // Header is now "round {round}" with no denominator.
    expect(page).toMatch(/round \{round\}/);
    expect(page).not.toMatch(/round \{round\} of 3/);
  });
});
