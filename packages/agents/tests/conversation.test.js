import { describe, it, expect } from 'vitest';
import './setup.js';
import { Conversation } from '../src/core/conversation.js';

class StubAgent {
  constructor(name, queue) {
    this.name = name;
    this.queue = [...queue];
    this.template = { name };
  }
  async run() {
    const next = this.queue.shift() || { content: '', parsed: null };
    return { response: { content: next.content || '' }, parsed: next.parsed ?? null, agent: this.name };
  }
}

describe('Conversation', () => {
  it('terminates in 1 round when responder is satisfied', async () => {
    const agentB = new StubAgent('b', [{ content: 'because of X' }]);
    const agentA = new StubAgent('a', [{ parsed: { status: 'satisfied' } }]);
    const conv = new Conversation(agentA, agentB, { maxRounds: 3 });
    const r = await conv.ask('Why X?');
    expect(r.rounds).toBe(1);
    expect(r.status).toBe('satisfied');
  });

  it('escalates with follow_up across rounds', async () => {
    const agentB = new StubAgent('b', [{ content: 'A' }, { content: 'B' }, { content: 'C' }]);
    const agentA = new StubAgent('a', [
      { parsed: { status: 'follow_up', followUp: 'follow-up-1' } },
      { parsed: { status: 'follow_up', followUp: 'follow-up-2' } },
      { parsed: { status: 'satisfied' } },
    ]);
    const conv = new Conversation(agentA, agentB, { maxRounds: 3 });
    const r = await conv.ask('Why X?');
    expect(r.rounds).toBe(3);
    expect(r.status).toBe('satisfied');
  });

  it('hits max rounds and returns transcript with status: unresolved', async () => {
    const agentB = new StubAgent('b', [{ content: 'A' }, { content: 'B' }]);
    const agentA = new StubAgent('a', [
      { parsed: { status: 'follow_up', followUp: 'q2' } },
      { parsed: { status: 'follow_up', followUp: 'q3' } },
    ]);
    const conv = new Conversation(agentA, agentB, { maxRounds: 2 });
    const r = await conv.ask('Why X?');
    expect(r.rounds).toBe(2);
    expect(r.status).toBe('follow_up');
  });

  it('terminates on disagree', async () => {
    const agentB = new StubAgent('b', [{ content: 'X' }]);
    const agentA = new StubAgent('a', [{ parsed: { status: 'disagree' } }]);
    const conv = new Conversation(agentA, agentB, { maxRounds: 3 });
    const r = await conv.ask('Why X?');
    expect(r.rounds).toBe(1);
    expect(r.status).toBe('disagree');
  });
});
