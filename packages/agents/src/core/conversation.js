import { createLogger } from './log.js';

const log = createLogger('conversation');

// Hard safety cap. Conversations run until SATISFIED / DISAGREE / stale, with
// this many rounds as the absolute ceiling.
const HARD_CAP_ROUNDS = 20;
const DEFAULT_STALE_THRESHOLD = 2;

export class Conversation {
  constructor(agentA, agentB, { maxRounds = HARD_CAP_ROUNDS, staleThreshold = DEFAULT_STALE_THRESHOLD, sessionId } = {}) {
    if (!agentA || !agentB) throw new Error('Conversation requires two agents');
    this.agentA = agentA;
    this.agentB = agentB;
    this.maxRounds = Math.max(1, Math.min(HARD_CAP_ROUNDS, maxRounds));
    this.staleThreshold = Math.max(1, staleThreshold);
    this.sessionId = sessionId;
  }

  async ask(originalQuestion) {
    const transcript = [];
    let currentQuestion = originalQuestion;
    let staleCount = 0;
    let lastFollowUp = null;

    for (let round = 1; round <= this.maxRounds; round++) {
      const answerResult = await this.agentB.run({
        task: `[interrogation:answer]\nQuestion: ${currentQuestion}\n\nProvide a thorough, evidence-backed answer.`,
        sessionId: this.sessionId,
      });
      const answer = answerResult.response?.content || '';

      const evalResult = await this.agentA.run({
        task: [
          '[interrogation:evaluate]',
          `Original question: ${originalQuestion}`,
          `Answer received: ${answer}`,
          '',
          'Reply with ONLY JSON: { "status": "satisfied" | "follow_up" | "disagree", "followUp": "string (only if follow_up)" }',
        ].join('\n'),
        sessionId: this.sessionId,
      });

      const evaluation = evalResult.parsed && typeof evalResult.parsed === 'object'
        ? evalResult.parsed
        : { status: 'satisfied' };

      transcript.push({ round, question: currentQuestion, answer, evaluation });

      const status = evaluation.status;
      if (status === 'satisfied' || status === 'disagree') break;

      // Stale detection: if the follow-up question is identical to the prior
      // round's follow-up, the loop is going in circles.
      if (lastFollowUp && evaluation.followUp === lastFollowUp) {
        staleCount++;
        if (staleCount >= this.staleThreshold) {
          log.info('conversation went stale', { rounds: transcript.length });
          break;
        }
      } else {
        staleCount = 0;
      }
      lastFollowUp = evaluation.followUp;
      currentQuestion = evaluation.followUp || originalQuestion;
    }

    const final = transcript[transcript.length - 1]?.evaluation?.status || 'unresolved';
    log.info('conversation complete', { rounds: transcript.length, status: final });
    return { transcript, status: final, rounds: transcript.length };
  }
}
