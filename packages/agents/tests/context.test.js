import { describe, it, expect } from 'vitest';
import './setup.js';
import { countTokens, allocate, shouldGraduate, mechanicalSummary } from '../src/index.js';

describe('countTokens', () => {
  it('counts tokens at ~4 chars per token', () => {
    expect(countTokens('1234')).toBe(1);
    expect(countTokens('hello world')).toBe(3);
  });

  it('handles arrays of messages', () => {
    expect(countTokens([{ content: '1234' }, { content: '1234' }])).toBe(2);
  });

  it('returns 0 for null/undefined', () => {
    expect(countTokens(null)).toBe(0);
    expect(countTokens(undefined)).toBe(0);
  });
});

describe('allocate', () => {
  it('respects 32K default budget', () => {
    const r = allocate({ context: 'short context' });
    expect(r.budget).toBe(32000);
    expect(r.overBudget).toBe(false);
  });

  it('flags over-budget allocations', () => {
    const huge = 'x'.repeat(200000);
    const r = allocate({ context: huge });
    expect(r.overBudget).toBe(true);
  });

  it('reserves space for output', () => {
    const r = allocate({ context: 'small' });
    expect(r.remaining).toBeLessThan(r.budget);
  });
});

describe('shouldGraduate', () => {
  it('triggers above 70% by default', () => {
    expect(shouldGraduate(22000, 32000)).toBe(false);
    expect(shouldGraduate(23000, 32000)).toBe(true);
  });
});

describe('mechanicalSummary', () => {
  it('returns full text under 1500 chars', () => {
    const r = mechanicalSummary('plan', 'short text');
    expect(r.summary).toBe('short text');
    expect(r._truncated).toBe(false);
  });

  it('truncates middle for long text', () => {
    // mechanicalSummary now passes through anything under 16K chars; build a
    // 30K-char artifact so we cross the new threshold.
    const long = 'a'.repeat(8500) + 'MIDDLE'.repeat(2000) + 'z'.repeat(8500);
    const r = mechanicalSummary('plan', long);
    expect(r._truncated).toBe(true);
    expect(r.summary).toMatch(/truncated/);
  });
});
