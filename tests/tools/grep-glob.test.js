import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { grep } from '../../lib/tools/grep.js';
import { glob } from '../../lib/tools/glob.js';

let root;
beforeEach(() => {
  root = path.join(os.tmpdir(), 'openforge-grep-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(path.join(root, 'src'), { recursive: true });
  writeFileSync(path.join(root, 'src', 'a.js'), 'import x from "y"\nconsole.log(1)\n');
  writeFileSync(path.join(root, 'src', 'b.js'), 'const x = 1\nimport y from "z"\n');
  mkdirSync(path.join(root, 'node_modules', 'pkg'), { recursive: true });
  writeFileSync(path.join(root, 'node_modules', 'pkg', 'lib.js'), 'import secret\n');
});
afterEach(() => { try { rmSync(root, { recursive: true, force: true }); } catch {} });

describe('grep', () => {
  it('finds a regex match across files', () => {
    const r = grep({ pattern: '^import', projectRoot: root });
    expect(r.matches.length).toBeGreaterThanOrEqual(2);
    expect(r.matches.some((m) => m.text.startsWith('import'))).toBe(true);
  });

  it('skips node_modules by default', () => {
    const r = grep({ pattern: 'secret', projectRoot: root });
    expect(r.matches).toEqual([]);
  });

  it('annotates matches with inFunction when sessionState is provided', () => {
    const r0 = grep({ pattern: 'console', projectRoot: root });
    const consoleMatch = r0.matches.find(m => m.text.includes('console'));
    expect(consoleMatch).toBeTruthy();
    const filePath = consoleMatch.file;

    const sessionState = {
      fileMap: {
        [filePath]: {
          functions: [{ name: 'myFunc', line: 1, endLine: 2 }],
        },
      },
    };
    const r = grep({ pattern: 'console', projectRoot: root, sessionState });
    const match = r.matches.find(m => m.text.includes('console'));
    expect(match).toBeTruthy();
    expect(match.inFunction).toBe('myFunc');
  });

  it('works without sessionState (no inFunction field)', () => {
    const r = grep({ pattern: 'console', projectRoot: root });
    const match = r.matches.find(m => m.text.includes('console'));
    expect(match).toBeTruthy();
    expect(match.inFunction).toBeUndefined();
  });
});

describe('glob', () => {
  it('finds js files under src', () => {
    const r = glob({ pattern: 'src/**/*.js', projectRoot: root });
    expect(r.matches.sort()).toEqual(['src/a.js', 'src/b.js']);
  });

  it('skips node_modules', () => {
    const r = glob({ pattern: '**/*.js', projectRoot: root });
    expect(r.matches.every((m) => !m.includes('node_modules'))).toBe(true);
  });
});
