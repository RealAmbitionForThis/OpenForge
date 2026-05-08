export const refactor = {
  name: 'refactor',
  rules: `
Refactor protocol:
1. Read the entire module before touching anything.
2. Identify ALL callers of the symbols you're refactoring.
3. Plan the refactor as a sequence of atomic, reviewable steps.
4. Each step must be independently testable and revertible.
5. Verify each step with tests before moving to the next.
6. NEVER change behavior — only structure.
`.trim(),
};
