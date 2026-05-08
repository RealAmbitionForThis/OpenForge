// Builds the learned-rules context block that gets injected into the coder's
// prompt. SOFT 500-token cap — never truncates. When the corpus exceeds the
// cap we set overflow=true and the chat route emits a UI warning. The full
// rule list still ships to the coder; the alert just prompts the user to
// run cleanup.
import { parseExistingRules } from './store.js';

export const SOFT_CONTEXT_TOKEN_CAP = 500;
const HEADER = '<learned_rules>';
const FOOTER = '</learned_rules>';

function approxTokens(text) {
  return Math.ceil(String(text || '').length / 4);
}

// Returns { content, tokens, ruleCount, overflow }. `content` is the empty
// string when there are no rules. Caller injects content into the system
// prompt; if `overflow` is true the caller should emit a warning so the UI
// can prompt the user to run cleanup. We do NOT drop rules — that would mean
// the coder silently loses guidance, which is the worse failure mode.
export function buildLearnedRulesContext(projectRoot, { softCap = SOFT_CONTEXT_TOKEN_CAP } = {}) {
  const rules = parseExistingRules(projectRoot);
  if (rules.length === 0) {
    return { content: '', tokens: 0, ruleCount: 0, overflow: false, softCap };
  }
  const lines = rules.map((r) => `- ${r}`);
  const content = `${HEADER}\n${lines.join('\n')}\n${FOOTER}`;
  const tokens = approxTokens(content);
  return {
    content,
    tokens,
    ruleCount: rules.length,
    overflow: tokens > softCap,
    softCap,
  };
}
