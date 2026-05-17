import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { MonitoredOperation, getRegistry } from '@openforge/agents';
import { defaultConfig } from '../config/defaults.js';
import { safeEmit } from '../emit/safe-emit.js';

// Spawn a SECOND llama-server with the vision GGUF. The main coding server
// keeps running on its port; this one binds to profile.endpoint's port.
// Returns { proc, getStderr }. Caller MUST kill it in a finally.
export function startVisionServer(profile, { spawnFn = spawn } = {}) {
  if (!profile?._resolvedPath && !profile?.local_path) {
    throw new Error('startVisionServer requires profile.local_path');
  }
  const endpointUrl = new URL(profile.endpoint || 'http://localhost:8081/v1');
  const port = endpointUrl.port || '8081';
  const modelPath = profile._resolvedPath || profile.local_path;
  const args = ['-m', modelPath];

  // Vision projector is required for VL inference. Multi-modal embeddings
  // come out of the mmproj graph, not the main GGUF, and llama-server
  // refuses image inputs without it. Validate up-front so the user gets a
  // clear message instead of an opaque server crash.
  if (profile.mmproj_path) {
    if (!existsSync(profile.mmproj_path)) {
      throw new Error(`Vision projector file not found at ${profile.mmproj_path} — download the mmproj file alongside the model GGUF`);
    }
    args.push('--mmproj', profile.mmproj_path);
  }

  args.push(
    '-ngl', '99',
    // Newer llama.cpp requires '-fa on' (auto/on/off); the old bare '-fa'
    // flag misparses the next arg as the FA value and crashes.
    '-fa', 'on',
    '--parallel', '1',
    '-c', String(profile.context_size || 8192),
    '-n', String(profile.max_tokens || 2048),
    '--host', '0.0.0.0',
    '--port', port,
  );
  let proc;
  try {
    proc = spawnFn('llama-server', args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: false,
    });
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      throw new Error('llama-server not found in PATH. Install llama.cpp first.');
    }
    throw err;
  }
  let stderr = '';
  if (proc?.stderr?.on) {
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
  }
  proc.on('error', (err) => {
    if (err && err.code === 'ENOENT') {
      // surfaced via getStderr/exit reason
      stderr += '\nllama-server not found in PATH.';
    }
  });
  return { proc, getStderr: () => stderr };
}

// Poll /v1/models until 200 or timeout. Wrapped in a monitored operation
// so the UI can show a spinner with elapsed seconds while the model loads
// into VRAM (can take 30-90s for a multi-GB GGUF). The monitor timeout is
// padded above the loop's own deadline so the loop's "did not respond within"
// error wins, giving callers a stable error message.
export async function waitForServer(endpoint, { maxWaitMs = defaultConfig.visual_testing.server_start_timeout, intervalMs = 1000, fetchFn = globalThis.fetch, emit, proc } = {}) {
  const emitEvent = safeEmit(emit);
  const op = new MonitoredOperation('vision-server-start', {
    timeout: maxWaitMs + 5000,
    onProgress: (detail, elapsed) => {
      if (detail?.ready) return;
      emitEvent({ type: 'vision_server_loading', elapsed, message: `Loading vision model... ${Math.round(elapsed / 1000)}s` });
    },
    onTimeout: () => {
      emitEvent({ type: 'vision_server_timeout', endpoint });
    },
  });
  if (proc) op.trackChild(proc);
  const registry = getRegistry();
  registry.register(op);

  try {
    await op.run(async (monitor) => {
      const start = Date.now();
      while (Date.now() - start < maxWaitMs) {
        if (monitor.signal().aborted) throw new Error('vision-server-start aborted');
        try {
          const res = await fetchFn(`${endpoint.replace(/\/$/, '')}/models`, {
            signal: AbortSignal.timeout(2000),
          });
          if (res.ok) {
            monitor.reportProgress({ ready: true });
            return true;
          }
        } catch {
          // server not ready yet
        }
        monitor.reportProgress({ waiting: true });
        await new Promise((r) => setTimeout(r, intervalMs));
      }
      throw new Error(`Vision server did not respond within ${Math.round(maxWaitMs / 1000)}s at ${endpoint}`);
    });
    return true;
  } finally {
    registry.complete(op);
  }
}

export function stopVisionServer(proc) {
  if (!proc) return;
  if (proc.killed) return;
  try {
    proc.kill('SIGTERM');
  } catch {
    // already dead
  }
  setTimeout(() => {
    if (proc && !proc.killed) {
      try {
        proc.kill('SIGKILL');
      } catch {
        // already dead
      }
    }
  }, 5000).unref?.();
}
