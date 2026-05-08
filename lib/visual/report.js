import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function compileReport(results, outputDir) {
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const lines = [
    '# Visual Testing Report',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    '---',
    '',
  ];

  if (results.skipped) {
    lines.push('## Skipped');
    lines.push('');
    lines.push(results.skipReason || 'Visual testing was skipped.');
    lines.push('');
  }

  if (results.fixed?.length) {
    lines.push('## Fixed (council approved, coder resolved)');
    lines.push('');
    for (const r of results.fixed) {
      lines.push(`### ${r.page}`);
      lines.push(r.analysis || r.description || 'Resolved');
      lines.push('');
    }
  }

  if (results.deferred?.length) {
    lines.push('## Deferred (cosmetic, not urgent)');
    lines.push('');
    for (const r of results.deferred) {
      lines.push(`### ${r.page}`);
      lines.push(r.analysis || r.description || '');
      lines.push('');
    }
  }

  if (results.dismissed?.length) {
    lines.push('## Dismissed (false positives)');
    lines.push('');
    for (const r of results.dismissed) {
      lines.push(`### ${r.page}`);
      lines.push(r.analysis || r.description || '');
      lines.push('');
    }
  }

  if (results.unresolved?.length) {
    lines.push('## Unresolved (could not fix within max cycles)');
    lines.push('');
    for (const r of results.unresolved) {
      lines.push(`### ${r.page}`);
      lines.push(r.analysis || r.description || '');
      lines.push('');
    }
  }

  if (results.councilLog) {
    lines.push('## Council Debate Summary');
    lines.push('');
    lines.push(results.councilLog);
  }

  const reportPath = join(outputDir, 'report.md');
  writeFileSync(reportPath, lines.join('\n'));
  writeFileSync(join(outputDir, 'report.json'), JSON.stringify(results, null, 2));
  return reportPath;
}
