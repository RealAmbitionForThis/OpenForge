
export function buildSystemUser(systemPrompt, userContent) {
  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userContent },
  ];
}
