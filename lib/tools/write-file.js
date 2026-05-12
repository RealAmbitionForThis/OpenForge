import { mkdirSync, writeFileSync, statSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { resolveSafe } from './jail.js';
import { autoCommitFile } from './git-auto.js';



// Exported for direct unit testing of the byte-count contract.
export function verifyWriteSize(absPath, expectedBytes) {
  let stat;
  try { stat = statSync(absPath); } catch (err) {
    throw new Error(`write_file post-write stat failed for ${absPath}: ${err.message}`);
  }
  if (expectedBytes > 0 && stat.size === 0) {
    throw new Error(
      `write_file wrote 0 bytes to ${absPath} but expected ${expectedBytes}. ` +
      `File system reported success but content is missing.`,
    );
  }
  return stat;
}

export function writeFile({ path: relPath, content, projectRoot, sessionId = null, config = null, agent = 'coder' }) {
  const abs = resolveSafe(projectRoot, relPath);

  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf-8');

  const expectedBytes = Buffer.byteLength(content, 'utf-8');
  // Verify the file exists with the expected content size — catches the
  // pathological "write returned ok but file is 0 bytes" case.
  verifyWriteSize(abs, expectedBytes);

  // Auto-commit through git when available + enabled. No-op on no-git projects.
  const summary = `${path.basename(relPath)} (${expectedBytes} bytes)`;
  const commit = autoCommitFile({
    projectRoot,
    relPath,
    message: `write ${summary}`,
    agent,
    config,
  });

  return {
    ok: true,
    path: relPath,
    bytes: expectedBytes,
    commit: commit.ok ? { sha: commit.sha, message: commit.message } : null,
    commitSkipped: commit.ok ? null : commit.reason,
  };
}

export const writeFileSchema = {
  type: 'function',
  function: {
    name: 'write_file',
    description: 'Create a new file (or overwrite an existing one) inside the project root. Creates parent dirs as needed. Auto-committed when the project is a git repo.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Path relative to project root.' },
        content: { type: 'string', description: 'File content.' },
      },
      required: ['path', 'content'],
    },
  },
};
