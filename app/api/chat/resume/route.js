import { createLogger, hasCheckpoint } from '@openforge/agents';
import { loadSession } from '../../../../lib/sessions/session.js';
import { getProjectRoot } from '../../../../lib/project-root.js';
import { getRunner } from '../../../../lib/pipeline/runner.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const log = createLogger('api/chat/resume');

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const { sessionId } = body;

  if (!sessionId) {
    return Response.json({ error: 'sessionId required' }, { status: 400 });
  }

  const session = loadSession(sessionId);
  if (!session) return Response.json({ error: 'session not found' }, { status: 404 });

  const projectRoot = getProjectRoot();
  if (!hasCheckpoint(projectRoot, sessionId)) {
    return Response.json({ error: 'no checkpoint found for this session' }, { status: 404 });
  }

  try {
    const runner = getRunner();
    const result = runner.startResume({ sessionId });
    return Response.json(result);
  } catch (err) {
    log.error('failed to resume pipeline', { error: err.message, sessionId });
    return Response.json({ error: err.message }, { status: 500 });
  }
}
