import { getQueue } from '@openforge/agents';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('session');
  const queue = getQueue();
  const status = queue.getStatus(sessionId ? { sessionId } : {});
  return Response.json(status);
}
