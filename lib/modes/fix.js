export const fix = {
  name: 'fix',
  rules: `
Bug fix protocol:
1. Reproduce the bug (or describe how to) before changing code.
2. Identify the ROOT cause, not just the symptom.
3. Fix the root cause.
4. Write a regression test that would have caught the bug.
5. Verify the fix passes the new test AND existing tests.
6. If you cannot pinpoint the root cause, ask the user — do NOT guess.
`.trim(),
};
