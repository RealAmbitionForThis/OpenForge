// Undo via `git revert` of the most recent forge: commits. Replaces the old
// stash-based undo because git is now the canonical source of truth for
// agent-made edits.

import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { getProjectRoot } from '../../../lib/project-root.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function runGit(cwd, args) {
  return execSync(`git ${args}`, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000, windowsHide: true }).trim();
}

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const steps = Math.max(1, Math.min(20, body.steps || 1));
  const root = getProjectRoot();

  if (!existsSync(path.join(root, '.git'))) {
    return Response.json({ error: 'Project is not a git repository; undo unavailable.' }, { status: 400 });
  }

  try {
    // Find the N most recent forge: commits. Revert them newest-first so the
    // tree ends up at the state before the first forge: commit.
    const log = runGit(root, `log -n 50 --pretty=format:%H%x09%s`);
    const lines = log.split('\n').filter(Boolean);
    const forgeShas = [];
    for (const line of lines) {
      const [sha, ...rest] = line.split('\t');
      const subject = rest.join('\t');
      if (/^forge:/i.test(subject)) forgeShas.push(sha);
      else if (forgeShas.length > 0) break;
    }
    if (forgeShas.length === 0) {
      return Response.json({ ok: false, error: 'No recent forge: commits to undo.' }, { status: 400 });
    }
    const toRevert = forgeShas.slice(0, steps);
    const reverted = [];
    for (const sha of toRevert) {
      runGit(root, `revert --no-edit ${sha}`);
      reverted.push(sha);
    }
    return Response.json({ ok: true, reverted });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 400 });
  }
}
