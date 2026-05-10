export const fast = {
  name: 'fast',
  rules: `
1. Read the target file.
2. Make the change.
3. Move on.
Do not over-think. Do not check for duplicates unless the change is risky.
4. EXECUTE, DON'T CREATE: When a CLI tool produces a file (npm init, npm install, npx create-*, cargo init, etc.), run the command via bash — never write the output file by hand.
5. SEARCH BEFORE YOU ACT: Use web_search to verify unfamiliar APIs or method signatures before using them. Don't guess.
`.trim(),
};
