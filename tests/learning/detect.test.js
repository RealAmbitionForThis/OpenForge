import { describe, it, expect } from 'vitest';
import '../setup.js';
import { isCorrection } from '../../lib/learning/detect.js';

describe('isCorrection', () => {
  it('detects strong correction patterns', () => {
    expect(isCorrection("no, don't use console.log, use the logger")).toBe(true);
    expect(isCorrection("never use eval here")).toBe(true);
    expect(isCorrection("we don't use Redux in this codebase")).toBe(true);
    expect(isCorrection("our convention is camelCase for files")).toBe(true);
    expect(isCorrection("in this project we use Pino for logging")).toBe(true);
  });

  it('does not flag a normal task message', () => {
    expect(isCorrection("add a login page")).toBe(false);
    expect(isCorrection("write tests for the order service")).toBe(false);
    expect(isCorrection("hello, can you help me debug this?")).toBe(false);
  });

  it('weak patterns require a previous assistant message', () => {
    expect(isCorrection("actually we use Zustand not Redux")).toBe(false);
    expect(isCorrection("actually we use Zustand not Redux", "I'll use Redux for state.")).toBe(true);
    expect(isCorrection("wait, change that to Pino")).toBe(false);
    expect(isCorrection("wait, change that to Pino", "Created the logger using Winston.")).toBe(true);
  });

  it('handles empty / non-string input safely', () => {
    expect(isCorrection('')).toBe(false);
    expect(isCorrection(null)).toBe(false);
    expect(isCorrection(undefined)).toBe(false);
  });
});
