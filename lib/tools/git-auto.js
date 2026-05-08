// Git auto-commit helpers.
//
// Every successful write_file / edit_file commits its single changed file with
// a `forge:` prefix so the user can audit what the agents did and use
// `git revert` as the undo mechanism. If the project has no .git directory
// these helpers are no-ops — agents still write files, just without commits.

import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const DEFAULT_PREFIX = 'forge';

let warnedNoGit = false;

export function isGitRepo(projectRoot) {
  return existsSync(path.join(projectRoot, '.git'));
}

function gitConfig(config) {
  const g = config?.git || {};
  return {
    autoCommit: g.auto_commit !== false,
    branchPerSession: g.branch_per_session === true,
    commitPrefix: g.commit_prefix || DEFAULT_PREFIX,
  };
}

function runGit(projectRoot, args, { allowFailure = false } = {}) {
  try {
    const stdout = execSync(`git ${args}`, {
      cwd: projectRoot,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 15000,
      windowsHide: true,
    });
    return { ok: true, stdout: stdout.trim() };
  } catch (err) {
    if (allowFailure) return { ok: false, error: err.message, stderr: err.stderr?.toString?.() || '' };
    throw err;
  }
}

// Stage and commit a single file. Returns { ok, sha, message } or { ok:false, reason }.
// reason is informational — agents don't need to retry on git failure.
export function autoCommitFile({ projectRoot, relPath, message, agent, config }) {
  if (!isGitRepo(projectRoot)) {
    if (!warnedNoGit) {
      console.log('[forge git] No .git directory — auto-commit disabled. File writes still happen.');
      warnedNoGit = true;
    }
    return { ok: false, reason: 'no-git' };
  }
  const cfg = gitConfig(config);
  if (!cfg.autoCommit) return { ok: false, reason: 'auto-commit-disabled' };

  // Quote path for the shell. Forward slashes are fine on Windows git.
  const safePath = relPath.replace(/\\/g, '/').replace(/"/g, '\\"');
  const stage = runGit(projectRoot, `add -- "${safePath}"`, { allowFailure: true });
  if (!stage.ok) return { ok: false, reason: 'stage-failed', error: stage.stderr || stage.error };

  // Detect whether the staging produced any actual change. Avoid empty commits.
  const status = runGit(projectRoot, 'diff --cached --name-only', { allowFailure: true });
  if (!status.ok || !status.stdout) return { ok: false, reason: 'no-staged-change' };

  const subject = `${cfg.commitPrefix}: ${message}${agent ? ` (${agent})` : ''}`.replace(/"/g, '\\"');
  const commit = runGit(
    projectRoot,
    `commit -m "${subject}" --no-verify -- "${safePath}"`,
    { allowFailure: true },
  );
  if (!commit.ok) return { ok: false, reason: 'commit-failed', error: commit.stderr || commit.error };

  const sha = runGit(projectRoot, 'rev-parse --short HEAD', { allowFailure: true });
  return { ok: true, sha: sha.stdout || null, message: subject };
}

// Create (or switch to) a per-session branch. Idempotent: if the branch already
// exists we just switch to it. Returns { ok, branch } or { ok:false, reason }.
export function ensureSessionBranch({ projectRoot, sessionId, config }) {
  if (!isGitRepo(projectRoot)) return { ok: false, reason: 'no-git' };
  const cfg = gitConfig(config);
  if (!cfg.branchPerSession) return { ok: false, reason: 'branch-per-session-disabled' };
  if (!sessionId) return { ok: false, reason: 'no-session-id' };

  const short = String(sessionId).slice(-8).replace(/[^a-zA-Z0-9_-]/g, '');
  const branch = `${cfg.commitPrefix}/session-${short}`;
  const exists = runGit(projectRoot, `rev-parse --verify --quiet "${branch}"`, { allowFailure: true });
  if (exists.ok) {
    const checkout = runGit(projectRoot, `checkout "${branch}"`, { allowFailure: true });
    return checkout.ok ? { ok: true, branch, created: false } : { ok: false, reason: 'checkout-failed', error: checkout.error };
  }
  const create = runGit(projectRoot, `checkout -b "${branch}"`, { allowFailure: true });
  if (!create.ok) return { ok: false, reason: 'create-failed', error: create.error };
  return { ok: true, branch, created: true };
}

// Return the diff produced by all `forge:` commits made since the session
// branch diverged from its upstream (or since HEAD~N if no branch). Used by
// safety-diff and diff-reviewer.
export function getRecentForgeDiff({ projectRoot, since = null, maxCommits = 50 }) {
  if (!isGitRepo(projectRoot)) return { ok: false, reason: 'no-git' };
  // Find the most recent run of forge-prefixed commits and diff that range.
  const log = runGit(projectRoot, `log -n ${maxCommits} --pretty=format:%H%x09%s`, { allowFailure: true });
  if (!log.ok || !log.stdout) return { ok: true, diff: '', commits: [] };
  const lines = log.stdout.split('\n');
  const forgeShas = [];
  for (const line of lines) {
    const [sha, subject] = line.split('\t');
    if (subject && /^forge:/i.test(subject)) forgeShas.push(sha);
    else if (forgeShas.length > 0) break; // stop at first non-forge commit
  }
  if (forgeShas.length === 0) return { ok: true, diff: '', commits: [] };
  const newest = forgeShas[0];
  const oldestParent = `${forgeShas[forgeShas.length - 1]}^`;
  const diff = runGit(projectRoot, `diff "${oldestParent}".."${newest}"`, { allowFailure: true });
  return {
    ok: true,
    diff: diff.stdout || '',
    commits: forgeShas,
    range: { from: oldestParent, to: newest },
  };
}

// Reset the warned-once flag — used by tests.
export function resetGitState() {
  warnedNoGit = false;
}
