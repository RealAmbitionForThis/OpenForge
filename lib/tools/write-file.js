import { mkdirSync, writeFileSync, statSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { resolveSafe } from './jail.js';
import { autoCommitFile } from './git-auto.js';

// Extensions worth syntax-checking for balanced delimiters.
const CODE_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx',
  '.py', '.rb', '.go', '.rs', '.java', '.c', '.cpp', '.h',
  '.cs', '.php', '.swift', '.kt', '.scala', '.lua',
  '.json', '.yaml', '.yml', '.xml', '.html', '.css', '.scss',
  '.sh', '.bash', '.zsh',
]);

// Language-agnostic syntax sanity check. Catches the #1 local-model failure:
// garbled code with unclosed strings, missing parens, broken brackets.
// Returns null if OK, error string if bad.
function syntaxSanityCheck(content, relPath) {
  const ext = path.extname(relPath).toLowerCase();
  if (!CODE_EXTENSIONS.has(ext)) return null;

  const errors = [];

  // 1. Bracket/paren/brace balance
  const stack = [];
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const closers = new Set([')', ']', '}']);
  let inString = false;
  let stringChar = null;
  let escaped = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (escaped) { escaped = false; continue; }
    if (ch === '\\') { escaped = true; continue; }

    if (inString) {
      if (ch === stringChar) inString = false;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      inString = true;
      stringChar = ch;
      continue;
    }

    if (pairs[ch]) stack.push({ ch, pos: i });
    if (closers.has(ch)) {
      const last = stack.pop();
      if (!last || pairs[last.ch] !== ch) {
        const line = content.slice(0, i).split('\n').length;
        errors.push(`Unmatched '${ch}' at line ${line}`);
      }
    }
  }

  if (inString) {
    errors.push(`Unclosed string literal (opened with ${stringChar})`);
  }
  for (const unclosed of stack) {
    const line = content.slice(0, unclosed.pos).split('\n').length;
    errors.push(`Unclosed '${unclosed.ch}' at line ${line}`);
  }

  // 2. Garble detection: broken keywords (spaces inside common keywords)
  const garblePatterns = [
    /\bfunct\s+ion\b/, /\brequi\s+re\b/, /\bPromis\s+e\b/,
    /\bretur\s+n\b/, /\bexpor\s+t\b/, /\bimpor\s+t\b/,
    /\bconst\s+ructor\b/, /\bmodule\s*\.\s*expor\s+ts\b/,
  ];
  for (const pat of garblePatterns) {
    if (pat.test(content)) {
      errors.push(`Garbled keyword detected: ${content.match(pat)?.[0]}`);
    }
  }

  if (errors.length === 0) return null;
  return `Syntax sanity check failed for ${relPath}:\n${errors.join('\n')}\n\nYour code has fundamental syntax errors. Stop, re-read the existing file if editing, and write correct code.`;
}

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

  // Syntax sanity check BEFORE writing — reject garbled code.
  const syntaxError = syntaxSanityCheck(content, relPath);
  if (syntaxError) {
    throw new Error(syntaxError);
  }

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
