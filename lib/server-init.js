import {
  startHeartbeat,
  getHeartbeat,
  stopHeartbeat,
  startMemoryMonitor,
  getMemoryMonitor,
  stopMemoryMonitor,
  getQueue,
  getRegistry,
} from '@openforge/agents';
import { getConfig } from './config/loader.js';

let initialized = false;

// Bootstrap singletons that need to be running for monitoring/UX even when
// no agent run is active. Idempotent — Next.js HMR re-imports modules but
// the underlying globalThis-stashed objects survive.
export function ensureServerInit() {
  if (initialized) return getStatus();
  const config = getConfig();
  const monitoring = config?.monitoring || {};
  const endpoint = config?.llm?.endpoint || 'http://localhost:8080/v1';

  if (!getHeartbeat()) {
    const hb = startHeartbeat({
      endpoint,
      intervalMs: monitoring.heartbeat_interval ?? 15000,
    });
    const queue = getQueue();
    hb.on(({ status }) => {
      if (status === 'down') queue.pause('llm-down');
      else if (status === 'up') queue.resume();
    });
  }

  if (!getMemoryMonitor()) {
    startMemoryMonitor({
      thresholdMb: monitoring.memory_warning_mb ?? 1500,
    });
  }

  const queue = getQueue();
  queue.startStallDetection(config);

  // SIGINT/SIGTERM during dev (Ctrl+C in the terminal): kill spawned children
  // (vision server, bash commands), stop monitors, exit cleanly. Without this,
  // the Next.js process exits but vision-server/bash zombies live on.
  if (!globalThis.__openforgeShutdownInstalled) {
    const cleanup = () => {
      try { getRegistry().abortAll(); } catch {}
      try { stopHeartbeat(); } catch {}
      try { stopMemoryMonitor(); } catch {}
      try { getQueue().stopStallDetection(); } catch {}
    };
    process.on('SIGINT', () => { cleanup(); process.exit(0); });
    process.on('SIGTERM', () => { cleanup(); process.exit(0); });
    globalThis.__openforgeShutdownInstalled = true;
  }

  initialized = true;
  return getStatus();
}

export function getStatus() {
  const hb = getHeartbeat();
  const mem = getMemoryMonitor();
  return {
    initialized,
    heartbeat: hb?.status() || null,
    memory: mem?.getUsage() || null,
  };
}
