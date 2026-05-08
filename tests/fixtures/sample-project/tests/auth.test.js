import { describe, it, expect } from 'vitest';
import { validateEmail } from '../src/utils/helpers.js';

describe('validateEmail', () => {
  it('accepts a basic email', () => {
    expect(validateEmail('a@b.co')).toBe(true);
  });
  it('rejects non-strings', () => {
    expect(validateEmail(undefined)).toBe(false);
  });
});
