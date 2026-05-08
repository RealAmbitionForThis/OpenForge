import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export async function reportPhase(ctx, emit = () => {}) {
  const { sessionId, projectRoot, prior } = ctx;
  const outDir = path.join(projectRoot, '.forge', 'output');
  mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `${sessionId}.md`);

  const lines = [];
  lines.push(`# OpenForge session ${sessionId}`);
  lines.push('');
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push('');

  if (prior.understand) {
    lines.push('## Understand');
    const sm = prior.understand.systemMap;
    if (sm) {
      lines.push(`- Language: ${sm.language || 'unknown'}`);
      if (sm.framework) lines.push(`- Framework: ${sm.framework}`);
      if (sm.subsystems) lines.push(`- Subsystems: ${sm.subsystems.map((s) => s.name).join(', ')}`);
    }
    lines.push('');
  }

  if (prior.plan) {
    lines.push('## Plan');
    const steps = prior.plan?.plan?.steps || [];
    for (const s of steps) {
      lines.push(`### Step ${s.id}: ${s.description}`);
      if (s.files?.length) lines.push(`Files: ${s.files.join(', ')}`);
      lines.push('');
    }
  }

  if (prior.execute) {
    lines.push('## Execute');
    lines.push(`- Steps executed: ${prior.execute.stepsExecuted}`);
    lines.push(`- Files changed: ${(prior.execute.filesChanged || []).join(', ') || 'none'}`);
    lines.push('');
  }

  if (prior.review) {
    lines.push('## Review');
    lines.push(`- Health score: ${prior.review.healthScore ?? 'n/a'}`);
    lines.push('');
    for (const f of prior.review.findings || []) {
      lines.push(`### [${f.severity}] ${f.title}`);
      lines.push(`Location: \`${f.location}\``);
      if (f.description) lines.push(f.description);
      if (f.fix) lines.push(`**Fix:** ${f.fix}`);
      lines.push('');
    }
  }

  const content = lines.join('\n');
  writeFileSync(file, content, 'utf-8');
  emit({ type: 'report_ready', path: file, content });
  return { reportPath: file, content };
}
