// Vision analysis routes through the vision-analyzer agent template + the
// vision profile. Sampling and max_tokens come from those — never inline.
// Body construction lives entirely in llm.js (RealLLMClient.chat).
import { readFileSync } from 'node:fs';
import { RealLLMClient, getMockClient, isTestMode } from '@openforge/agents';
import { instantiateAgent } from '../agents/registry.js';

function buildVisionConfig(visionProfile, endpoint) {
  return {
    llm: { endpoint },
    models: { active: 'vision', profiles: { vision: visionProfile } },
  };
}

function buildPrompt(checks) {
  return [
    'Check each item below. Report ONLY problems. If everything looks fine reply with exactly "No issues found." and nothing else.',
    '',
    ...(checks || []).map((c, i) => `${i + 1}. ${c}`),
    '',
    'For each problem, output a single line:',
    '- What is wrong',
    '- Where on screen (top-left, center, bottom-right, etc.)',
    '- Severity word: "broken" / "ugly" / "minor"',
    '',
    'If you cannot tell from the screenshot, say so. Do not guess.',
  ].join('\n');
}

// Returns { page, screenshot, analysis, hasIssues, error }.
export async function analyzeScreenshot(
  screenshotPath,
  pageName,
  checks,
  visionEndpoint,
  options = {},
) {
  const { readFile = readFileSync, visionProfile, projectRoot } = options;
  let imageBase64;
  try {
    imageBase64 = readFile(screenshotPath).toString('base64');
  } catch (err) {
    return {
      page: pageName,
      screenshot: screenshotPath,
      analysis: null,
      hasIssues: false,
      error: `Could not read screenshot: ${err.message}`,
    };
  }

  // Vision profile may be missing in tests that don't construct one. Fall
  // back to a minimal shape so the mock client can dispatch by agent name.
  const profile = visionProfile || {
    gguf: 'qwen3-vl',
    endpoint: visionEndpoint,
    max_tokens: 2048,
    thinking: { supported: false, format: 'none' },
    sampling: { no_thinking: {} },
    tools: { supported: false },
  };
  const visionConfig = buildVisionConfig(profile, visionEndpoint);
  const agent = instantiateAgent('vision-analyzer', visionConfig, { projectRoot });

  const client = isTestMode() ? getMockClient() : new RealLLMClient(visionConfig);
  const promptText = buildPrompt(checks);
  const systemPrompt = agent.buildSystemPrompt({
    context: `Screenshot of the "${pageName}" page.`,
    task: promptText,
  });
  // Multimodal user message: the image first, then the prompt text. llama-server
  // OpenAI compat accepts content as an array of content blocks.
  const messages = [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: `data:image/png;base64,${imageBase64}` } },
        { type: 'text', text: promptText },
      ],
    },
  ];

  let response;
  try {
    response = await client.chat(messages, {
      agent,
      sessionId: options.sessionId || null,
      signal: options.signal || AbortSignal.timeout(profile.timeout || 30000),
    });
  } catch (err) {
    return {
      page: pageName,
      screenshot: screenshotPath,
      analysis: null,
      hasIssues: false,
      error: `Vision request failed: ${err.message}`,
    };
  }

  const content = (response?.content || '').trim();
  const noIssues = content.toLowerCase().includes('no issues found');
  const hasSeverityWord = /\b(broken|ugly|minor)\b/i.test(content);
  const looksAnalyzed = noIssues || hasSeverityWord;

  return {
    page: pageName,
    screenshot: screenshotPath,
    analysis: content,
    hasIssues: !noIssues && hasSeverityWord,
    error: looksAnalyzed
      ? null
      : `Vision response did not contain expected severity words: ${content.slice(0, 200)}`,
  };
}
