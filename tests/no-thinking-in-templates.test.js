import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOTS = [
  path.join(process.cwd(), 'lib', 'agents', 'templates'),
  path.join(process.cwd(), 'packages', 'agents', 'src', 'templates'),
];

function listYaml(dir) {
  return readdirSync(dir).filter((f) => f.endsWith('.yaml')).map((f) => path.join(dir, f));
}

describe('JOB 2 — no thinking in templates', () => {
  it('zero YAML files contain a thinking: line', () => {
    const offenders = [];
    for (const root of ROOTS) {
      for (const file of listYaml(root)) {
        const text = readFileSync(file, 'utf-8');
        if (/^\s*thinking\s*:/m.test(text)) offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('zero JS files read template.thinking', () => {
    // Walk lib/ and packages/agents/src — scripts/tests/INSTRUCTIONS.md excluded.
    const dirs = [
      path.join(process.cwd(), 'lib'),
      path.join(process.cwd(), 'packages', 'agents', 'src'),
    ];
    const offenders = [];
    function walk(d) {
      for (const entry of readdirSync(d, { withFileTypes: true })) {
        if (entry.isDirectory()) { walk(path.join(d, entry.name)); continue; }
        if (!entry.name.endsWith('.js')) continue;
        const full = path.join(d, entry.name);
        const txt = readFileSync(full, 'utf-8');
        if (/template\.thinking|template\?\.thinking/.test(txt)) offenders.push(full);
      }
    }
    for (const d of dirs) walk(d);
    expect(offenders).toEqual([]);
  });
});
