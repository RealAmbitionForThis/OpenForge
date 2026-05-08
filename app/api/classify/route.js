import { classify, composeCouncil } from '../../../lib/phases/classify.js';
import { getConfig } from '../../../lib/config/loader.js';
import { getProjectRoot } from '../../../lib/project-root.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const { message, plan, sessionId } = body;
  if (!message && !plan) {
    return Response.json({ error: 'message or plan required' }, { status: 400 });
  }
  const config = getConfig();
  const projectRoot = getProjectRoot();
  try {
    const classification = await classify(message || '', plan || null, { config, projectRoot, sessionId });
    const composition = composeCouncil(classification, config);
    return Response.json({ classification, composition });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
