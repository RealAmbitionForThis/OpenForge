// Cheap pattern detector — runs before any LLM call. Returns true when the
// user message looks like a correction of the previous assistant message.
// Pattern weights:
// - "strong" patterns fire on their own (the user states a rule directly)
// - "weak" patterns only fire if there IS a previous assistant message
//   (otherwise "actually let's go to the store" looks like a correction)

// Strong patterns are imperatives or explicit project conventions — these
// fire on their own without needing the prior assistant message for context.
const STRONG_PATTERNS = [
  /^no[,.]?\s/,
  /^wrong/,
  /^that['’]?s wrong/,
  /^that['’]?s not/,
  /\bdon['’]?t (use|do|add|put|create|import|call|write)/,
  /\bnever (use|do|add|put|create|import|call|write)/,
  /\balways (use|do|add|put|create|import|call|write)/,
  /\binstead (of|,?\s?use)/,
  /\bwe (don['’]?t|never|always)\b/,
  /\bnot like that\b/,
  /\bthat['’]?s not how\b/,
  /\bstop (using|doing|adding)/,
  /^use [^.\n,]+ (instead|not)\b/,
  /\bshould be [^.\n]+ not\b/,
  /\bour (pattern|convention|standard|rule|style) is\b/,
  /\bin this (project|codebase|repo) we\b/,
];

// Weak patterns describe a change without an explicit imperative — they need
// a prior assistant message to confirm the user is correcting that turn,
// not just narrating something unrelated.
const WEAK_PATTERNS = [
  /^actually\b/,
  /^wait\b/,
  /\bchange [^.\n]+ to\b/,
  /\breplace [^.\n]+ with\b/,
  /\bwe use [^.\n,]+ not\b/,
  /\bnot [^.\n]+[,.]?\s?(use|try|do)\b/,
];

export function isCorrection(userMessage, previousAssistantMessage = null) {
  if (typeof userMessage !== 'string' || !userMessage.trim()) return false;
  const msg = userMessage.toLowerCase();
  if (STRONG_PATTERNS.some((p) => p.test(msg))) return true;
  if (previousAssistantMessage && WEAK_PATTERNS.some((p) => p.test(msg))) return true;
  return false;
}

export const _patterns = { STRONG_PATTERNS, WEAK_PATTERNS };
