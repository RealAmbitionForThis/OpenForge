import { describe, it, expect, beforeEach } from 'vitest';
import './setup.js';
import { Council, getMockClient } from '../src/index.js';

function loadAgentFactory({ overrideName, overrideTemplate } = {}) {
  return (name) => {
    const tplName = overrideName?.[name] ?? name;
    const inline = overrideTemplate?.[name];
    return new MockAgent(tplName, inline);
  };
}

class MockAgent {
  constructor(name, override = null) {
    this.name = name;
    this.override = override;
    this.template = { name, schema: 'findings' };
  }
  async run({ context, task, sessionId, stream, onToken }) {
    if (this.override) {
      const parsed = this.override;
      const content = JSON.stringify(parsed);
      if (stream && onToken) {
        for (let i = 0; i < content.length; i += 8) onToken(content.slice(i, i + 8), 'content');
      }
      return { parsed, response: { content }, agent: this.name };
    }
    const mock = getMockClient();
    const result = await mock.chat([{ role: 'user', content: task || '' }], {
      agent: this, sessionId, stream, onToken,
    });
    let parsed = null;
    try { parsed = JSON.parse(result.content); } catch {}
    return { parsed, response: result, agent: this.name };
  }
}

describe('Council', () => {
  it('runs a 3-agent council and returns a verdict (advocate, critic, nitpicker)', async () => {
    const events = [];
    const council = new Council({
      agents: ['advocate', 'critic', 'nitpicker'],
      artifact: 'plan: create order model',
      task: 'Review this plan',
      sessionId: 'cou1',
      maxRounds: 1,
      loadAgent: loadAgentFactory(),
      emit: (e) => events.push(e),
    });
    const verdict = await council.run();
    expect(verdict.result).toMatch(/^(approved|approved_with_changes|rejected)$/);
    expect(verdict.votes.length).toBe(2);
    expect(events.some((e) => e.type === 'council_start')).toBe(true);
    expect(events.some((e) => e.type === 'council_verdict')).toBe(true);
  });

  it('detects unanimous approval when all voters approve', async () => {
    const council = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'x',
      task: 't',
      sessionId: 'cou2',
      maxRounds: 1,
      loadAgent: loadAgentFactory({
        overrideTemplate: {
          advocate: { findings: [], summary: 'all good' },
          critic: { findings: [], summary: 'no issues' },
        },
      }),
    });
    const v = await council.run();
    expect(v.result).toBe('approved');
    expect(v.unanimous).toBe(true);
  });

  it('breaks ties with the attacker/critic vote (conservative)', async () => {
    const council = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'x',
      task: 't',
      sessionId: 'cou3',
      maxRounds: 1,
      loadAgent: loadAgentFactory({
        overrideTemplate: {
          advocate: { findings: [], vote: 'approve' },
          critic: { findings: [], vote: 'reject' },
        },
      }),
    });
    const v = await council.run();
    expect(v.result).toBe('rejected');
  });

  it('auto-resolves a deadlock to the safer side in auto mode (no conservatives present)', async () => {
    const council = new Council({
      agents: ['voter1', 'voter2', 'voter3', 'voter4'],
      artifact: 'x',
      task: 't',
      sessionId: 'cou4',
      maxRounds: 1,
      mode: 'auto',
      loadAgent: loadAgentFactory({
        overrideTemplate: {
          voter1: { findings: [], vote: 'approve' },
          voter2: { findings: [], vote: 'reject' },
          voter3: { findings: [], vote: 'approve' },
          voter4: { findings: [], vote: 'reject' },
        },
      }),
    });
    const v = await council.run();
    expect(v.deadlock).toBe(true);
    expect(v.result).toBe('approved_with_changes');
  });

  it('breaks a tie toward reject when any conservative voted reject', async () => {
    const council = new Council({
      agents: ['advocate', 'critic', 'voter3', 'voter4'],
      artifact: 'x',
      task: 't',
      sessionId: 'cou4b',
      maxRounds: 1,
      loadAgent: loadAgentFactory({
        overrideTemplate: {
          advocate: { findings: [], vote: 'approve' },
          critic: { findings: [], vote: 'reject' },
          voter3: { findings: [], vote: 'approve' },
          voter4: { findings: [], vote: 'reject' },
        },
      }),
    });
    const v = await council.run();
    expect(v.result).toBe('rejected');
  });

  it('emits council events through the emit hook', async () => {
    const events = [];
    const council = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'x',
      task: 't',
      sessionId: 'cou5',
      maxRounds: 1,
      loadAgent: loadAgentFactory({
        overrideTemplate: {
          advocate: { findings: [{ id: 'A1', severity: 'nit', category: 'good', location: 'x', title: 't', description: 'd', evidence: '', fix: '' }] },
          critic: { findings: [{ id: 'C1', severity: 'critical', category: 'bug', location: 'x', title: 't', description: 'd', evidence: '', fix: 'fix me' }] },
        },
      }),
      emit: (e) => events.push(e),
    });
    await council.run();
    expect(events.find((e) => e.type === 'council_speaker' && e.agent === 'advocate')).toBeTruthy();
    expect(events.find((e) => e.type === 'council_vote' && e.agent === 'critic')).toBeTruthy();
  });

  it('rolls up critical findings into the changes list', async () => {
    const council = new Council({
      agents: ['advocate', 'critic'],
      artifact: 'x',
      task: 't',
      sessionId: 'cou6',
      maxRounds: 1,
      loadAgent: loadAgentFactory({
        overrideTemplate: {
          advocate: { findings: [], vote: 'approve' },
          critic: {
            findings: [
              { id: 'X1', severity: 'critical', category: 'race', location: 'x', title: 't', description: 'd', evidence: '', fix: 'add lock' },
            ],
          },
        },
      }),
    });
    const v = await council.run();
    expect(v.changes).toContain('add lock');
    expect(v.result).toBe('approved_with_changes');
  });

  it('refuses < 2 agents', () => {
    expect(() => new Council({ agents: ['only-one'], sessionId: 's', artifact: 'x', task: 't' })).toThrow();
  });
});
