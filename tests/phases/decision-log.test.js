import { describe, it, expect } from 'vitest';
import { generateDecisionLog } from '../../lib/phases/decision-log.js';

describe('generateDecisionLog', () => {
  it('generates log from complete artifacts', () => {
    const artifacts = {
      plan: {
        plan: {
          steps: [
            { id: '1', description: 'Create file' },
            { id: '2', description: 'Edit config' },
          ],
        },
      },
      council: {
        verdict: { result: 'approved', unanimous: true, changes: [] },
      },
      execute: {
        stepResults: [
          { stepId: '1', filesChanged: ['a.js'], qa: { total: 0 } },
          { stepId: '2', filesChanged: ['b.js'], qa: { total: 2 } },
        ],
      },
    };

    const log = generateDecisionLog(artifacts);
    expect(log).toHaveLength(4);
    expect(log[0].phase).toBe('plan');
    expect(log[0].decision).toBe('2 steps planned');
    expect(log[1].phase).toBe('council');
    expect(log[1].unanimous).toBe(true);
    expect(log[2].phase).toBe('execute');
    expect(log[2].step).toBe('1');
    expect(log[3].qaFindings).toBe(2);
  });

  it('handles missing artifacts gracefully', () => {
    expect(generateDecisionLog({})).toEqual([]);
    expect(generateDecisionLog({ plan: {} })).toEqual([]);
    expect(generateDecisionLog({ council: {} })).toEqual([]);
    expect(generateDecisionLog({ execute: {} })).toEqual([]);
  });

  it('includes council changes', () => {
    const artifacts = {
      council: {
        verdict: {
          result: 'approved_with_changes',
          unanimous: false,
          changes: ['Fix error handling', 'Add tests'],
        },
      },
    };
    const log = generateDecisionLog(artifacts);
    expect(log).toHaveLength(1);
    expect(log[0].changes).toEqual(['Fix error handling', 'Add tests']);
  });
});
