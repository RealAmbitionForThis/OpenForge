import { agenticLoop, getClient, mechanicalCompact } from '@openforge/agents';
import { executeTool, getToolSchemas, TOOL_NAMES } from '../tools/registry.js';
import { loadSession } from '../sessions/session.js';

const SYSTEM_PROMPT = `You are a helpful coding assistant working in a project directory.

You have tools for reading, writing, and editing files, running bash commands, searching code, and using git. Use them directly when the user asks.

Read files before editing. Keep responses concise. If you change code, briefly explain what you did.

Project root: {{projectRoot}}`;

export async function chatPhase(ctx, emit = () => {}) {
  const { config, sessionId, projectRoot, message, abortSignal } = ctx;
  const client = getClient(config?.llm || {});
  const toolSchemas = getToolSchemas(TOOL_NAMES);
  const summarizer = async (msgs) => mechanicalCompact(msgs);

  const session = loadSession(sessionId);
  const history = (session?.messages || [])
    .filter(m => (m.role === 'user' || m.role === 'assistant') && m.content?.trim())
    .slice(-20);

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT.replace('{{projectRoot}}', projectRoot) },
    ...history,
  ];

  if (!messages.some(m => m.role === 'user')) {
    messages.push({ role: 'user', content: message });
  }

  emit({ type: 'agent_start', name: 'chat', sessionId });

  const result = await agenticLoop({
    client,
    messages,
    tools: toolSchemas,
    sessionId,
    abortSignal,
    contextBudget: config?.agents?.context_budget || 32000,
    summarizer,
    executeTool: async ({ name, args }) => {
      return await executeTool({ name, args, projectRoot, sessionId, config, agent: 'chat' });
    },
    emit,
  });

  emit({ type: 'agent_complete', name: 'chat', sessionId, tokensUsed: result.usage });

  return {
    content: result.content,
    iterations: result.iterations,
  };
}
