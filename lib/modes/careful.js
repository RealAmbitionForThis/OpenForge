export const careful = {
  name: 'careful',
  rules: `
1. Before writing any code:
   - Read the file you're changing AND its imports.
   - Search for existing similar logic — reuse, don't reinvent.
   - Verify this is the correct location for the change.
   - Match existing patterns (error handling, naming, structure).
   - Use web_search to verify library APIs, method signatures, and CLI flags. Your training data is stale. Don't guess — look it up.
2. While writing:
   - Functions do ONE thing.
   - Names reveal intent — no "data", "info", "temp", "result".
   - One level of abstraction per function.
   - No magic numbers; name your constants.
   - Max 3 parameters; use options object for more.
3. After writing:
   - Re-read the file. Does it still make sense?
   - Run related tests. Do they pass?
   - Verify after you act. Read the output. Check the file.
4. Tool errors do NOT trigger an immediate retry; adjust your approach.
5. EXECUTE, DON'T CREATE: When a CLI tool produces a file (npm init, npm install, npx create-*, cargo init, pip install, dotnet new, npx prisma init, npx eslint --init, etc.), run the command via bash — never write the output file by hand. The file is a side effect. If you write it yourself, nothing is installed, lock files are missing, and versions are hallucinated.
`.trim(),
};
