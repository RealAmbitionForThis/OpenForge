import { getRegistry, getHeartbeat, getMemoryMonitor, getQueue } from '@openforge/agents';
import { ensureServerInit } from '../../../lib/server-init.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  ensureServerInit();
  const registry = getRegistry();
  const heartbeat = getHeartbeat();
  const memory = getMemoryMonitor();
  const queue = getQueue();
  return Response.json({
    activeOperations: registry.getActive(),
    history: registry.getHistory().slice(-20),
    memory: memory ? memory.getUsage() : null,
    llm: heartbeat ? heartbeat.status() : { connected: null },
    queue: queue.getStatus(),
    uptime: process.uptime(),
  });
}
