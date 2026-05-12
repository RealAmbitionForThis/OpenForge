import { describe, it, expect } from 'vitest';
import './setup.js';

// Re-import the route file to access pickPhases via dynamic eval. The route
// module isn't designed to be imported in node (Next runtime), so instead we
// re-derive the phase list by reading the source. Cheap but covers the spec:
// goal mode must include council BEFORE execute, and must end with report.
import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('goal mode pipeline', () => {
  it('runs understand -> plan -> council -> execute -> report -> cleanup (council reviews plan before files are written)', () => {
    const src = readFileSync(path.resolve('lib/pipeline/phases.js'), 'utf-8');
    const goalBlock = src.match(/case 'goal':[\s\S]*?\];/);
    expect(goalBlock, 'goal mode case must exist in pickPhases').toBeTruthy();
    const phases = [...goalBlock[0].matchAll(/name:\s*'([a-z-]+)'/g)].map((m) => m[1]);
    expect(phases).toEqual(['understand', 'plan', 'council', 'execute', 'report', 'cleanup']);
    expect(phases.indexOf('council')).toBeLessThan(phases.indexOf('execute'));
    expect(phases.indexOf('report')).toBeLessThan(phases.indexOf('cleanup'));
  });
});
