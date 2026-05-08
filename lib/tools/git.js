import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

function gitAvailable(projectRoot) {
  return existsSync(path.join(projectRoot, '.git'));
}

const ALLOWED_SUBCOMMANDS = new Set(['status', 'diff', 'log', 'blame', 'show', 'branch', 'stash']);

export function git({ args, projectRoot, timeout = 30000 }) {
  if (!gitAvailable(projectRoot)) {
    return { ok: false, error: 'Not a git repository (no .git directory).' };
  }
  if (!Array.isArray(args) || args.length === 0) {
    throw new Error('git requires a non-empty args array');
  }
  const sub = String(args[0]).toLowerCase();
  if (!ALLOWED_SUBCOMMANDS.has(sub)) {
    throw new Error(`git subcommand "${sub}" not allowed. Allowed: ${[...ALLOWED_SUBCOMMANDS].join(', ')}`);
  }

  const cmd = ['git', ...args].map((a) => /\s/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a).join(' ');
  try {
    const stdout = execSync(cmd, {
      cwd: projectRoot,
      encoding: 'utf-8',
      timeout,
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
    });
    return { ok: true, stdout };
  } catch (err) {
    return { ok: false, exitCode: err.status ?? 1, stderr: err.stderr?.toString?.() || err.message };
  }
}

export const gitSchema = {
  type: 'function',
  function: {
    name: 'git',
    description: 'Run a read-only git subcommand: status, diff, log, blame, show, branch, stash.',
    parameters: {
      type: 'object',
      properties: { args: { type: 'array', items: { type: 'string' }, description: 'Git args (e.g. ["status", "--short"]).' } },
      required: ['args'],
    },
  },
};
