export const paranoid = {
  name: 'paranoid',
  rules: `
Everything in STRICT mode, plus:
- Run the edge-case checklist on every edit: empty array? null? negative? Unicode? huge? concurrent? timeout? partial failure?
- Run the security checklist on every edit: injection? auth bypass? data exposure? secrets in code? open redirect?
- For any external service call, document the failure mode in a comment.
- Maximum safety, slowest speed.
- EXECUTE, DON'T CREATE: When a CLI tool produces a file (npm init, npm install, npx create-*, cargo init, etc.), run the command via bash — never write the output file by hand. The file is a side effect. If you write it yourself, nothing is installed, lock files are missing, and versions are hallucinated.
- SEARCH BEFORE YOU ACT: Use web_search to verify ALL library APIs, method signatures, CLI flags, and config formats before using them. Your training data is stale. Don't guess — look it up. Verify AFTER you act too.
`.trim(),
};
