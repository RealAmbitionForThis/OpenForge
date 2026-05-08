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

export function getToolSchemas(names = TOOL_NAMES) {
  return names.map((n) => SCHEMAS[n]).filter(Boolean);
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
    const allowDangerous = config?.tools?.bash?.allow_dangerous === true;
    // Pass config + agent to write/edit so they can auto-commit with the
    // active git settings and tag the commit with the agent name.
    const ctx = { ...parsed, projectRoot, sessionId, allowDangerous, config, agent };
    const result = await handler(ctx);
    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: err.message, name: err.name };
  }
}
