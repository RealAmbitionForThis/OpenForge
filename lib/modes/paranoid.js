export const paranoid = {
  name: 'paranoid',
  rules: `
Everything in STRICT mode, plus:
- Run the edge-case checklist on every edit: empty array? null? negative? Unicode? huge? concurrent? timeout? partial failure?
- Run the security checklist on every edit: injection? auth bypass? data exposure? secrets in code? open redirect?
- For any external service call, document the failure mode in a comment.
- Maximum safety, slowest speed.
`.trim(),
};
