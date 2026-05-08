import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import './setup.js';
import { writeProjectConfig, clearProjectConfig } from '../lib/project-config.js';
import { resetProjectRoot } from '../lib/project-root.js';
import { resolveSafe, PathEscapeError } from '../lib/tools/jail.js';
import { grep } from '../lib/tools/grep.js';
import { glob } from '../lib/tools/glob.js';

let target;
let savedCwd;

beforeEach(() => {
  target = path.join(os.tmpdir(), 'forge-jail-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(path.join(target, 'src'), { recursive: true });
  mkdirSync(path.join(target, 'app'), { recursive: true });
  mkdirSync(path.join(target, 'tests'), { recursive: true });
  writeFileSync(path.join(target, 'src', 'a.js'), 'const SRC_TOKEN = 1;\n');
  writeFileSync(path.join(target, 'app', 'b.js'), 'const APP_TOKEN = 2;\n');
  writeFileSync(path.join(target, 'tests', 'c.js'), 'const TEST_TOKEN = 3;\n');
  // Project-config writes to process.cwd()/.forge/project.json. Run from a
  // temp cwd so the test never touches the real openforge config file.
  savedCwd = process.cwd();
  const cwd = path.join(os.tmpdir(), 'forge-jail-cwd-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(cwd, { recursive: true });
  process.chdir(cwd);
  resetProjectRoot();
  clearProjectConfig();
});

afterEach(() => {
  resetProjectRoot();
  clearProjectConfig();
  try { process.chdir(savedCwd); } catch {}
  try { rmSync(target, { recursive: true, force: true }); } catch {}
});

describe('project whitelist', () => {
  it('writeProjectConfig persists root and includeDirs', () => {
    const result = writeProjectConfig({ root: target, includeDirs: ['src', 'app'] });
    expect(result.ok).toBe(true);
    expect(result.config.root).toBe(path.resolve(target));
    expect(result.config.includeDirs).toEqual(['src', 'app']);
  });

  it('rejects a non-existent root', () => {
    const result = writeProjectConfig({ root: path.join(target, 'does-not-exist') });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/does not exist/);
  });

  it('jail rejects paths outside whitelisted dirs', () => {
    writeProjectConfig({ root: target, includeDirs: ['src', 'app'] });
    expect(() => resolveSafe(target, 'tests/c.js')).toThrow(PathEscapeError);
    // Inside whitelist: allowed.
    expect(resolveSafe(target, 'src/a.js')).toBe(path.resolve(target, 'src', 'a.js'));
    expect(resolveSafe(target, 'app/b.js')).toBe(path.resolve(target, 'app', 'b.js'));
  });

  it('jail still allows the project root itself (so package.json reads work)', () => {
    writeProjectConfig({ root: target, includeDirs: ['src'] });
    writeFileSync(path.join(target, 'package.json'), '{"name":"x"}');
    expect(() => resolveSafe(target, '.')).not.toThrow();
    expect(() => resolveSafe(target, 'package.json')).not.toThrow();
  });

  it('grep with no dir + whitelist scans only whitelisted subdirs', () => {
    writeProjectConfig({ root: target, includeDirs: ['src', 'app'] });
    const result = grep({ pattern: 'TOKEN', projectRoot: target });
    const files = result.matches.map((m) => m.file);
    expect(files.some((f) => f.includes('src'))).toBe(true);
    expect(files.some((f) => f.includes('app'))).toBe(true);
    expect(files.some((f) => f.includes('tests'))).toBe(false);
  });

  it('glob respects whitelist when cwd is the root', () => {
    writeProjectConfig({ root: target, includeDirs: ['src'] });
    const result = glob({ pattern: '**/*.js', projectRoot: target });
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]).toMatch(/a\.js$/);
  });

  it('with NO whitelist, grep scans everything as before', () => {
    const result = grep({ pattern: 'TOKEN', projectRoot: target });
    expect(result.matches).toHaveLength(3);
  });
});
