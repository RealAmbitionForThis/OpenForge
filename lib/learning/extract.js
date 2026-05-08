// Calls the rule-extractor agent. Returns null when the agent declined
// (empty response, too long, ends with "?"). All sampling/max_tokens come
// from the rule-extractor.yaml template + the active model profile.
import { instantiateAgent } from '../agents/registry.js';

export async function extractRule({
  userMessage,
  previousAssistantMessage,
  config = {},
  projectRoot,
  sessionId,
}) {
  if (!userMessage) return null;
  const agent = instantiateAgent('rule-extractor', config?.llm || {}, { projectRoot });
  const context = `Assistant's previous action: ${
    (previousAssistantMessage || 'unknown').slice(0, 500)
  }`;
  const task = `User's correction: ${userMessage.trim()}`;
  let result;
  try {
    result = await agent.run({ context, task, sessionId });
  } catch (err) {
    return null;
  }
  const raw = typeof result?.parsed === 'string' ? result.parsed : (result?.response?.content || '');
  const rule = String(raw || '').trim();
  if (!rule) return null;
  if (rule.length > 150) return null;
  if (rule.endsWith('?')) return null;
  // Strip markdown / quote wrappers the model may add despite the rules.
  return rule.replace(/^["'`]+/, '').replace(/["'`]+$/, '').trim();
}
