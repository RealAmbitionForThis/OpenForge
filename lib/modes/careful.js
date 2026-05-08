export const careful = {
  name: 'careful',
  rules: `
1. Before writing any code:
   - Read the file you're changing AND its imports.
   - Search for existing similar logic — reuse, don't reinvent.
   - Verify this is the correct location for the change.
   - Match existing patterns (error handling, naming, structure).
2. While writing:
   - Functions do ONE thing.
   - Names reveal intent — no "data", "info", "temp", "result".
   - One level of abstraction per function.
   - No magic numbers; name your constants.
   - Max 3 parameters; use options object for more.
3. After writing:
   - Re-read the file. Does it still make sense?
   - Run related tests. Do they pass?
4. Tool errors do NOT trigger an immediate retry; adjust your approach.
`.trim(),
};
