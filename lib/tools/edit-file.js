import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createPatch } from 'diff';
import { resolveSafe } from './jail.js';
import { autoCommitFile } from './git-auto.js';

// Exported for direct unit testing of the verification contract.
// Reads the file from disk, normalizes line endings, and asserts newText is
// present. Used by editFile and surfaceable from tests.
export function verifyEditApplied(absPath, newTextNormalized) {
  const reread = readFileSync(absPath, 'utf-8').replace(/\r\n/g, '\n');
  if (!reread.includes(newTextNormalized)) {
    throw new Error(
      `Edit appeared to apply but verification read-back failed for ${absPath}. ` +
      `The file may not contain your changes — check for permission issues or another writer.`,
    );
  }
}

export function editFile({ path: relPath, oldText, newText, projectRoot, sessionId = null, config = null, agent = 'coder' }) {
  if (typeof oldText !== 'string' || typeof newText !== 'string') {
    throw new Error('edit_file requires string oldText and newText');
  }
  const abs = resolveSafe(projectRoot, relPath);
  if (!existsSync(abs)) throw new Error(`File not found: ${relPath}`);

  const original = readFileSync(abs, 'utf-8').replace(/\r\n/g, '\n');
  const oldNormalized = oldText.replace(/\r\n/g, '\n');
  const newNormalized = newText.replace(/\r\n/g, '\n');

  if (oldNormalized === newNormalized) {
    return { ok: false, error: 'oldText equals newText, nothing to change' };
  }

  const occurrences = original.split(oldNormalized).length - 1;
  if (occurrences === 0) {
    throw new Error(`oldText not found in ${relPath}. Add more surrounding context to make the match unique.`);
  }
  if (occurrences > 1) {
    throw new Error(`oldText appears ${occurrences} times in ${relPath}. Add more surrounding context to make the match unique.`);
  }

  const updated = original.replace(oldNormalized, newNormalized);
  writeFileSync(abs, updated, 'utf-8');

  // Read-back verification: catches the most common agent failure mode where
  // the model claims to have edited a file but the edit didn't take.
  verifyEditApplied(abs, newNormalized);

  const patch = createPatch(relPath, original, updated, '', '');
  const commit = autoCommitFile({
    projectRoot,
    relPath,
    message: `edit ${path.basename(relPath)}`,
    agent,
    config,
  });

  return {
    ok: true,
    path: relPath,
    diff: patch,
    verified: true,
    commit: commit.ok ? { sha: commit.sha, message: commit.message } : null,
    commitSkipped: commit.ok ? null : commit.reason,
  };
}

export const editFileSchema = {
  type: 'function',
  function: {
    name: 'edit_file',
    description: 'Edit a file by replacing an exact unique occurrence of oldText with newText. Auto-committed when the project is a git repo. Verifies the edit by reading the file back.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Path relative to project root.' },
        oldText: { type: 'string', description: 'Exact text to replace. Must be unique in the file.' },
        newText: { type: 'string', description: 'Replacement text.' },
      },
      required: ['path', 'oldText', 'newText'],
    },
  },
};
