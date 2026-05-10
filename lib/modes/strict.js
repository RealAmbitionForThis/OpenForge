export const strict = {
  name: 'strict',
  rules: `
Everything in CAREFUL mode, plus:
- After EVERY edit, re-read and self-review using the clean-code rules.
- Reject changes that introduce code smells (deep nesting, long functions, magic numbers).
- New functions REQUIRE corresponding tests in the same change.
- Refuse to add a dependency without explicit user approval.
- EXECUTE, DON'T CREATE: When a CLI tool produces a file (npm init, npm install, npx create-*, cargo init, etc.), run the command via bash — never write the output file by hand. The file is a side effect. If you write it yourself, nothing is installed, lock files are missing, and versions are hallucinated.
- SEARCH BEFORE YOU ACT: Use web_search to verify library APIs, method signatures, and CLI flags before using them. Your training data is stale. Don't guess — look it up.
`.trim(),
};
