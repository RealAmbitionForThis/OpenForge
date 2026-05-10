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
7. EXECUTE, DON'T CREATE: When a CLI tool produces a file (npm init, npm install, npx create-*, cargo init, etc.), run the command via bash — never write the output file by hand.
8. SEARCH BEFORE YOU ACT: Use web_search to verify library APIs and method signatures before using them. Don't guess.
`.trim(),
};
