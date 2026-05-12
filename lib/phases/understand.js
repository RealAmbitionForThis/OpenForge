import { listDir } from '../tools/list-dir.js';
import { glob } from '../tools/glob.js';
import { grep } from '../tools/grep.js';
import { readFile } from '../tools/read-file.js';
import { instantiateAgent } from '../agents/registry.js';
import { getTokenMonitor } from '@openforge/agents';
import { createSessionState, deserializeState, serializeState } from '../session-state.js';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';

const SOURCE_GLOBS = ['**/*.js', '**/*.jsx', '**/*.ts', '**/*.tsx', '**/*.py'];

const CACHE_FILE = '.forge/cache/codebase-state.json';

function computeCodebaseHash(sourceFiles, projectRoot) {
  const entries = sourceFiles.map(f => {
    try { return `${f}:${statSync(path.resolve(projectRoot, f)).mtimeMs}`; }
    catch { return f; }
  });
  return createHash('sha256').update(entries.join('\n')).digest('hex');
}

function loadCachedState(projectRoot, hash) {
  const cachePath = path.resolve(projectRoot, CACHE_FILE);
  if (!existsSync(cachePath)) return null;
  try {
    const cached = JSON.parse(readFileSync(cachePath, 'utf-8'));
    if (cached.hash === hash) return cached;
  } catch {}
  return null;
}

function saveCachedState(projectRoot, hash, result) {
  const cachePath = path.resolve(projectRoot, CACHE_FILE);
  const dir = path.dirname(cachePath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(cachePath, JSON.stringify({ hash, ...result }, null, 2), 'utf-8');
  } catch {}
}

export async function understandPhase(ctx, emit = () => {}) {
  const { config, sessionId, projectRoot } = ctx;

  const tree = listDir({ projectRoot, depth: 3 });

  let pkg = null;
  try {
    const pkgRaw = readFile({ path: 'package.json', projectRoot });
    pkg = stripLineNumbers(pkgRaw);
  } catch {}

  const sourceFiles = [];
  for (const pattern of SOURCE_GLOBS) {
    const r = glob({ pattern, projectRoot });
    sourceFiles.push(...r.matches);
  }

  const hash = computeCodebaseHash(sourceFiles, projectRoot);
  const cached = loadCachedState(projectRoot, hash);
  if (cached) {
    emit({ type: 'phase_cached', name: 'understand', sessionId });
    return {
      systemMap: cached.systemMap,
      sessionState: deserializeState(cached.sessionState),
      sourceFileCount: sourceFiles.length,
      rawAgentUsage: null,
      cached: true,
    };
  }

  let importGraph = null;
  try {
    importGraph = grep({
      pattern: '^\\s*(import |const \\w+ = require\\()',
      projectRoot,
      glob: SOURCE_GLOBS[0],
    });
  } catch {}

  const fileHeads = {};
  for (const f of sourceFiles.slice(0, 50)) {
    try {
      const content = readFile({ path: f, projectRoot });
      fileHeads[f] = content.split('\n').slice(0, 60).join('\n');
    } catch {}
  }

  const context = JSON.stringify({
    rootListing: tree,
    packageJson: pkg,
    sourceFileCount: sourceFiles.length,
    sourceFiles,
    fileHeads,
    importSamples: importGraph?.matches.slice(0, 50),
  }, null, 2);

  emit({ type: 'agent_start', name: 'architect', sessionId });
  const agent = instantiateAgent('architect', config?.llm || {}, { projectRoot });
  const result = await agent.run({
    context,
    task: 'Identify the language, framework, test framework, entry points, and group files into named subsystems.',
    sessionId,
    stream: true,
    onToken: (content, source) => emit({ type: 'token', content, source: source || 'content' }),
  });
  if (result.usage) getTokenMonitor().track(sessionId, 'architect', 'understand', result.usage);
  emit({ type: 'agent_complete', name: 'architect', sessionId, tokensUsed: result.usage });

  const sessionState = createSessionState(result.parsed);

  saveCachedState(projectRoot, hash, {
    systemMap: result.parsed,
    sessionState: serializeState(sessionState),
  });

  return {
    systemMap: result.parsed,
    sessionState,
    sourceFileCount: sourceFiles.length,
    rawAgentUsage: result.usage,
  };
}

function stripLineNumbers(text) {
  return text.split('\n').map((l) => l.replace(/^\s*\d+\s*\|\s/, '')).join('\n');
}
