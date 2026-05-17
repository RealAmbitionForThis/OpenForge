import { spawn } from 'node:child_process';
import { platform } from 'node:os';
import { resolveSafe } from './jail.js';
import { MonitoredOperation, getRegistry } from '@openforge/agents';
import { defaultConfig } from '../config/defaults.js';
import { safeEmit } from '../emit/safe-emit.js';

const DENY_PATTERNS = [
  /\brm\s+-rf?\b/i,
  /\bdel\s+\/[sq]\b/i,
  /\bformat\s+[a-z]:/i,
  /\bdd\s+if=/i,
  /\bmkfs\b/i,
  /\bgit\s+push.*--force\b/i,
  /\bgit\s+reset\s+--hard\b/i,
  />\s*\/dev\//i,
  /\brm\s+-r\b.*\.\./,
  /\bSet-ExecutionPolicy\b/i,
  /-ExecutionPolicy\s+(Bypass|Unrestricted)/i,
  /\bsudo\b/i,
  /\bcurl\b.*\|\s*(ba)?sh\b/i,
  /\bwget\b.*\|\s*(ba)?sh\b/i,
  /\bnpm\s+publish\b/i,
  /\bchmod\s+777\b/i,
  /\bkubectl\s+delete\b/i,
  /\bdocker\s+rm\b/i,
  />\s*\/etc\//i,
];

function isWindows() {
  return platform() === 'win32';
}

function pickShell() {
  return isWindows() ? 'powershell.exe' : '/bin/bash';
}

function shellArgs(command) {
  return isWindows()
    ? ['-NoProfile', '-NonInteractive', '-Command', command]
    : ['-c', command];
}

const DEFAULT_STALL_THRESHOLD = 30000;
const MAX_BUFFER_BYTES = 4 * 1024 * 1024;

export async function bash({ command, projectRoot, cwd = null, timeout, allowDangerous = false, emit, sessionId } = {}) {
  timeout = timeout ?? defaultConfig.tools.bash.timeout;
  if (typeof command !== 'string' || !command.trim()) {
    throw new Error('bash requires a non-empty command string');
  }
  if (!allowDangerous) {
    for (const re of DENY_PATTERNS) {
      if (re.test(command)) {
        throw new Error(`Refused dangerous command (matches ${re}). Set bash.allow_dangerous=true in config to override.`);
      }
    }
  }

  const workDir = cwd ? resolveSafe(projectRoot, cwd) : projectRoot;
  const shell = pickShell();
  const args = shellArgs(command);
  const emitEvent = safeEmit(emit);
  const label = command.length > 50 ? command.slice(0, 50) + '…' : command;

  const op = new MonitoredOperation(`bash: ${label}`, {
    timeout,
    stallThreshold: DEFAULT_STALL_THRESHOLD,
    metadata: { sessionId, command: command.slice(0, 200) },
    onStall: (ms) => {
      emitEvent({ type: 'bash_stall', sessionId, command: label, silent_for: ms,
        hint: 'Command produced no output recently — may be deadlocked or waiting for input' });
    },
    onTimeout: () => {
      emitEvent({ type: 'bash_timeout', sessionId, command: label, timeout });
    },
  });
  const registry = getRegistry();
  registry.register(op);

  try {
    return await op.run((monitor) => execAsync(shell, args, workDir, monitor));
  } catch (err) {
    return {
      ok: false,
      exitCode: 1,
      stdout: err.stdout || '',
      stderr: err.stderr || err.message,
      error: err.message,
      timedOut: op.status === 'timeout',
    };
  } finally {
    registry.complete(op);
  }
}

function execAsync(shell, args, cwd, monitor) {
  return new Promise((resolve, reject) => {
    let proc;
    try {
      proc = spawn(shell, args, {
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      reject(err);
      return;
    }
    monitor.trackChild(proc);

    let stdout = '';
    let stderr = '';
    let truncated = false;

    const onChunk = (target, chunk) => {
      if (truncated) return;
      const next = target === 'stdout' ? stdout + chunk.toString() : stderr + chunk.toString();
      if (next.length > MAX_BUFFER_BYTES) {
        truncated = true;
        if (target === 'stdout') stdout = next.slice(0, MAX_BUFFER_BYTES);
        else stderr = next.slice(0, MAX_BUFFER_BYTES);
        return;
      }
      if (target === 'stdout') stdout = next;
      else stderr = next;
      monitor.reportProgress({ bytes: stdout.length + stderr.length, target });
    };

    proc.stdout.on('data', (c) => onChunk('stdout', c));
    proc.stderr.on('data', (c) => onChunk('stderr', c));

    proc.on('error', (err) => {
      reject(Object.assign(err, { stdout, stderr }));
    });

    proc.on('close', (code) => {
      const ok = code === 0;
      resolve({
        ok,
        exitCode: code ?? 1,
        stdout,
        stderr,
        truncated,
        ...(ok ? {} : { error: stderr || `exit ${code}` }),
      });
    });

    monitor.signal().addEventListener('abort', () => {
      // Process may already be dead — silent catch is intentional.
      try { proc.kill('SIGTERM'); } catch {}
    }, { once: true });
  });
}

export const bashSchema = {
  type: 'function',
  function: {
    name: 'bash',
    description: 'Run a shell command in the project root. On Windows uses PowerShell. Refuses commands matching the deny-list unless bash.allow_dangerous is set.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Shell command. Use platform-appropriate syntax.' },
        cwd: { type: 'string', description: 'Working directory relative to project root.' },
        timeout: { type: 'number', description: `Timeout in ms (default ${defaultConfig.tools.bash.timeout}).` },
      },
      required: ['command'],
    },
  },
};
