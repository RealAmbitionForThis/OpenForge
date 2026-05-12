import { createLogger, hasCheckpoint, steer } from '@openforge/agents';
import { loadSession, appendMessage, saveSession } from '../../../lib/sessions/session.js';
import { getProjectRoot } from '../../../lib/project-root.js';
import { getRunner } from '../../../lib/pipeline/runner.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const log = createLogger('api/chat');

function generateSessionTitle(message) {
  let title = message
    .replace(/^(please |can you |could you |help me |i want to |i need to )/i, '')
    .replace(/\n.*/s, '')
    .trim();
  if (title.length > 60) {
    title = title.slice(0, 57).replace(/\s+\S*$/, '') + '...';
  }
  return title || 'Untitled session';
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const { message, sessionId, mode = 'build', codingMode, autoMode: autoModeOverride } = body;
  if (!message || !sessionId) {
    return Response.json({ error: 'message and sessionId required' }, { status: 400 });
  }
  const session = loadSession(sessionId);
  if (!session) return Response.json({ error: 'session not found' }, { status: 404 });

  const modeChanged = mode !== session.mode;
  const needsTitle = !session.title && message;
  if (needsTitle) session.title = generateSessionTitle(message);
  if (modeChanged) session.mode = mode;
  if (modeChanged || needsTitle) saveSession(session);

  const runner = getRunner();

  if (runner.isRunning(sessionId)) {
    appendMessage(sessionId, { role: 'user', content: message });
    steer(sessionId, message);
    return Response.json({ sessionId, status: 'steered' });
  }

  const priorMessages = session.messages || [];
  const previousAssistantMsg = [...priorMessages].reverse().find((m) => m.role === 'assistant')?.content || null;

  appendMessage(sessionId, { role: 'user', content: message });
  appendMessage(sessionId, { role: 'assistant', content: '' });

  try {
    const projectRoot = getProjectRoot();

    if (!modeChanged && hasCheckpoint(projectRoot, sessionId)) {
      const result = runner.startResume({ sessionId, message });
      return Response.json(result);
    }

    const result = runner.start({
      sessionId,
      message,
      mode,
      codingMode: codingMode || null,
      autoMode: autoModeOverride,
      previousAssistantMsg,
    });
    return Response.json(result);
  } catch (err) {
    log.error('failed to start pipeline', { error: err.message, sessionId });
    const status = /session.*not found/i.test(err.message) ? 404 : 500;
    return Response.json({ error: err.message }, { status });
  }
}
