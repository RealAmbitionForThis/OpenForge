import { listDir } from '../tools/list-dir.js';
import { glob } from '../tools/glob.js';
import { grep } from '../tools/grep.js';
import { readFile } from '../tools/read-file.js';
import { instantiateAgent } from '../agents/registry.js';
import { getTokenMonitor } from '@openforge/agents';

const SOURCE_GLOBS = ['**/*.js', '**/*.jsx', '**/*.ts', '**/*.tsx', '**/*.py'];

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

  let importGraph = null;
  try {
    importGraph = grep({
      pattern: '^\\s*(import |const \\w+ = require\\()',
      projectRoot,
      glob: SOURCE_GLOBS[0],
    });
  } catch {}

  const context = JSON.stringify({
    rootListing: tree,
    packageJson: pkg,
    sourceFileCount: sourceFiles.length,
    sampleFiles: sourceFiles.slice(0, 30),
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

  return {
    systemMap: result.parsed,
    sourceFileCount: sourceFiles.length,
    rawAgentUsage: result.usage,
  };
}

function stripLineNumbers(text) {
  return text.split('\n').map((l) => l.replace(/^\s*\d+\s*\|\s/, '')).join('\n');
}
