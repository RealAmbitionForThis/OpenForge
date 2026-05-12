import { readFile, readFileSchema } from './read-file.js';
import { writeFile, writeFileSchema } from './write-file.js';
import { editFile, editFileSchema } from './edit-file.js';
import { grep, grepSchema } from './grep.js';
import { glob, globSchema } from './glob.js';
import { bash, bashSchema } from './bash.js';
import { git, gitSchema } from './git.js';
import { testRunner, testRunnerSchema } from './test-runner.js';
import { listDir, listDirSchema } from './list-dir.js';
import { webSearch, webSearchSchema } from './web-search.js';
import { webFetch, webFetchSchema } from './web-fetch.js';

const HANDLERS = {
  read_file: readFile,
  write_file: writeFile,
  edit_file: editFile,
  grep,
  glob,
  bash,
  git,
  test_runner: testRunner,
  list_dir: listDir,
  web_search: webSearch,
  web_fetch: webFetch,
};

const SCHEMAS = {
  read_file: readFileSchema,
  write_file: writeFileSchema,
  edit_file: editFileSchema,
  grep: grepSchema,
  glob: globSchema,
  bash: bashSchema,
  git: gitSchema,
  test_runner: testRunnerSchema,
  list_dir: listDirSchema,
  web_search: webSearchSchema,
  web_fetch: webFetchSchema,
};

export const TOOL_NAMES = Object.keys(HANDLERS);

export const COUNCIL_TOOL_NAMES = ['read_file', 'grep', 'glob', 'list_dir', 'web_search', 'web_fetch'];

export function getToolSchemas(names = TOOL_NAMES) {
  return names.map((n) => SCHEMAS[n]).filter(Boolean);
}

const sessionReads = new Map();

function trackRead(sessionId, filePath) {
  if (!sessionId) return;
  if (!sessionReads.has(sessionId)) sessionReads.set(sessionId, new Set());
  sessionReads.get(sessionId).add(filePath);
}

function hasBeenRead(sessionId, filePath) {
  if (!sessionId) return true; // no session = no guard
  return sessionReads.get(sessionId)?.has(filePath) || false;
}

export function clearSessionReads(sessionId) {
  sessionReads.delete(sessionId);
  sessionSearchRuns.delete(sessionId);
}

const MAX_CONSECUTIVE_SEARCHES = 10;
const sessionSearchRuns = new Map();

function trackSearchRun(sessionId, toolName) {
  if (!sessionId) return;
  if (toolName === 'web_search' || toolName === 'web_fetch') {
    sessionSearchRuns.set(sessionId, (sessionSearchRuns.get(sessionId) || 0) + 1);
  } else {
    sessionSearchRuns.set(sessionId, 0); // reset on any non-search tool
  }
}

function isSearchLooping(sessionId) {
  if (!sessionId) return false;
  return (sessionSearchRuns.get(sessionId) || 0) >= MAX_CONSECUTIVE_SEARCHES;
}

export async function executeTool({ name, args, projectRoot, sessionId, config, agent = null }) {
  const handler = HANDLERS[name];
  if (!handler) {
    return { ok: false, error: `Unknown tool: ${name}` };
  }
  try {
    let parsed = args;
    if (typeof args === 'string') {
      try { parsed = JSON.parse(args); } catch { return { ok: false, error: 'Invalid JSON arguments' }; }
    }

    if ((name === 'web_search' || name === 'web_fetch') && isSearchLooping(sessionId)) {
      return {
        ok: false,
        error: `Search loop detected: you have called web_search/web_fetch ${MAX_CONSECUTIVE_SEARCHES} times in a row without writing or editing any code. Stop searching and proceed with your best knowledge. Use a non-search tool (write_file, edit_file, bash, etc.) before searching again.`,
      };
    }

    if (name === 'edit_file' && parsed?.path) {
      if (!hasBeenRead(sessionId, parsed.path)) {
        return {
          ok: false,
          error: `You must call read_file on "${parsed.path}" before editing it. You have not read this file in the current session. Call read_file first, then retry your edit using the exact text from the file.`,
        };
      }
    }

    const allowDangerous = config?.tools?.bash?.allow_dangerous === true;
    const ctx = { ...parsed, projectRoot, sessionId, allowDangerous, config, agent };
    const result = await handler(ctx);

    trackSearchRun(sessionId, name);

    if ((name === 'read_file' || name === 'write_file') && parsed?.path) {
      trackRead(sessionId, parsed.path);
    }

    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: err.message, name: err.name };
  }
}
