import { describe, it, expect } from 'vitest';
import { quickPlanReviewPhase } from '../../lib/phases/plan-review.js';

describe('quickPlanReviewPhase', () => {
  it('skips when plan has no steps', async () => {
    const result = await quickPlanReviewPhase({
      config: {},
      sessionId: 'test',
      projectRoot: '.',
      prior: { plan: { plan: { steps: [] } } },
      autoMode: true,
    });
    expect(result.approved).toBe(true);
    expect(result.skipped).toBe('no-plan');
  });

  it('skips when plan is null', async () => {
    const result = await quickPlanReviewPhase({
      config: {},
      sessionId: 'test',
      projectRoot: '.',
      prior: {},
      autoMode: true,
    });
    expect(result.approved).toBe(true);
    expect(result.skipped).toBe('no-plan');
  });

  it('skips when review_plan_first is disabled', async () => {
    const result = await quickPlanReviewPhase({
      config: { execute: { review_plan_first: false } },
      sessionId: 'test',
      projectRoot: '.',
      prior: { plan: { plan: { steps: [{ id: '1', description: 'test' }] } } },
      autoMode: true,
    });
    expect(result.approved).toBe(true);
    expect(result.skipped).toBe('disabled');
  });
});
