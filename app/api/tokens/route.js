import { getTokenMonitor } from '@openforge/agents';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('session');
  const tm = getTokenMonitor();
  if (sessionId) {
    return Response.json(tm.getSessionStats(sessionId) || { total: { total: 0 }, agents: [] });
  }
  return Response.json({ sessions: tm.listSessions() });
}
