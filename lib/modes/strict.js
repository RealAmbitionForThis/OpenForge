export const strict = {
  name: 'strict',
  rules: `
Everything in CAREFUL mode, plus:
- After EVERY edit, re-read and self-review using the clean-code rules.
- Reject changes that introduce code smells (deep nesting, long functions, magic numbers).
- New functions REQUIRE corresponding tests in the same change.
- Refuse to add a dependency without explicit user approval.
`.trim(),
};
