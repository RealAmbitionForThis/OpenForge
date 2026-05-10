const FINDINGS_SUFFIX = `
<rules>
1. Every finding MUST cite a specific file:line location.
2. Every finding MUST include actual code as evidence and a concrete fix.
3. Severity: critical (data loss, crash, security breach) | important (silent failure, incorrect state) | minor (unlikely edge case) | nit (cosmetic).
4. Do NOT report trivial style issues.
5. Do not fabricate file paths, line numbers, or code snippets you have not seen.
</rules>

<output>
Reply with ONLY valid JSON. Start with { end with }.
{
  "findings": [
    {
      "id": "string",
      "severity": "critical|important|minor|nit",
      "category": "string",
      "location": "file:line",
      "title": "string",
      "description": "string",
      "evidence": "string",
      "fix": "string"
    }
  ],
  "summary": "string"
}
</output>`;

export function getSharedSuffix(schema) {
  if (schema === 'findings') return FINDINGS_SUFFIX;
  return '';
}
