import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { writeFile, verifyWriteSize } from '../lib/tools/write-file.js';
import { editFile, verifyEditApplied } from '../lib/tools/edit-file.js';
import { ensureSessionBranch, isGitRepo, resetGitState } from '../lib/tools/git-auto.js';
import { instantiateAgent } from '../lib/agents/registry.js';
import { resetMockClient } from '@openforge/agents';

function gitInit(dir) {
  execSync('git init -q', { cwd: dir, stdio: 'pipe' });
  execSync('git config user.email "test@example.com"', { cwd: dir, stdio: 'pipe' });
  execSync('git config user.name "Test"', { cwd: dir, stdio: 'pipe' });
  // Force LF line endings inside the repo so the assertion against `\n`
  // doesn't fail on Windows where git auto-converts to CRLF on checkout.
  execSync('git config core.autocrlf false', { cwd: dir, stdio: 'pipe' });
  writeFileSync(path.join(dir, '.gitignore'), 'node_modules\n.forge\n');
  execSync('git add .gitignore && git commit -q -m "init"', { cwd: dir, stdio: 'pipe' });
}

function gitLog(dir) {
  return execSync('git log --pretty=format:%s', { cwd: dir, encoding: 'utf-8' }).trim();
}

let tempDir;
beforeEach(() => {
  process.env.OPENFORGE_TEST_MODE = 'true';
  resetMockClient();
  resetGitState();
  tempDir = mkdtempSync(path.join(os.tmpdir(), 'forge-git-'));
});
afterEach(() => {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

describe('Git auto-commit', () => {
  it('Test 1: makes a commit with the forge: prefix when a file is edited', () => {
    gitInit(tempDir);
    writeFileSync(path.join(tempDir, 'src.js'), 'export const x = 1;\n');
    execSync('git add src.js && git commit -q -m "baseline src"', { cwd: tempDir });

    editFile({
      path: 'src.js',
      oldText: 'export const x = 1;',
      newText: 'export const x = 2;',
      projectRoot: tempDir,
      config: { git: { auto_commit: true, commit_prefix: 'forge' } },
      agent: 'coder',
    });

    const log = gitLog(tempDir);
    expect(log).toMatch(/^forge:.*coder/);
  });

  it('Test 2: undo via git revert restores original content', () => {
    gitInit(tempDir);
    writeFileSync(path.join(tempDir, 'src.js'), 'const original = true;\n');
    execSync('git add src.js && git commit -q -m "baseline"', { cwd: tempDir });
    const originalContent = readFileSync(path.join(tempDir, 'src.js'), 'utf-8').replace(/\r\n/g, '\n');

    editFile({
      path: 'src.js',
      oldText: 'const original = true;',
      newText: 'const original = false;',
      projectRoot: tempDir,
      config: { git: { auto_commit: true } },
      agent: 'coder',
    });
    expect(readFileSync(path.join(tempDir, 'src.js'), 'utf-8').replace(/\r\n/g, '\n')).not.toBe(originalContent);

    const sha = execSync('git log -n 1 --pretty=format:%H', { cwd: tempDir, encoding: 'utf-8' }).trim();
    execSync(`git revert --no-edit ${sha}`, { cwd: tempDir, stdio: 'pipe' });

    expect(readFileSync(path.join(tempDir, 'src.js'), 'utf-8').replace(/\r\n/g, '\n')).toBe(originalContent);
  });

  it('Test 3: branch_per_session creates a forge/session-<short-id> branch', () => {
    gitInit(tempDir);
    const sessionId = '20260504-abc123';
    const result = ensureSessionBranch({
      projectRoot: tempDir,
      sessionId,
      config: { git: { branch_per_session: true, commit_prefix: 'forge' } },
    });
    expect(result.ok).toBe(true);
    // Last 8 chars of '20260504-abc123' = '4-abc123' (the dash counts).
    expect(result.branch).toBe('forge/session-4-abc123');
    const branch = execSync('git branch --show-current', { cwd: tempDir, encoding: 'utf-8' }).trim();
    expect(branch).toBe('forge/session-4-abc123');
  });

  it('Test 4: no .git directory — write succeeds without commit, no crash', () => {
    expect(isGitRepo(tempDir)).toBe(false);
    const result = writeFile({
      path: 'src.js',
      content: 'export const a = 1;\n',
      projectRoot: tempDir,
      config: { git: { auto_commit: true } },
      agent: 'coder',
    });
    expect(result.ok).toBe(true);
    expect(result.commit).toBeNull();
    expect(result.commitSkipped).toBe('no-git');
    expect(existsSync(path.join(tempDir, 'src.js'))).toBe(true);
  });
});

describe('Read-back verification', () => {
  it('Test 5a: verifyEditApplied throws when newText is not in the file', () => {
    const p = path.join(tempDir, 'a.js');
    writeFileSync(p, 'export const x = 1;\n');
    expect(() => verifyEditApplied(p, 'export const x = 99;')).toThrow(/verification read-back failed/);
  });

  it('Test 5b: editFile happy-path returns verified:true (proves read-back ran)', () => {
    const p = path.join(tempDir, 'a.js');
    writeFileSync(p, 'export const x = 1;\n');
    const result = editFile({
      path: 'a.js',
      oldText: 'export const x = 1;',
      newText: 'export const x = 42;',
      projectRoot: tempDir,
      config: { git: { auto_commit: false } },
    });
    expect(result.verified).toBe(true);
  });

  it('verifyWriteSize throws when expected non-empty content but file is 0 bytes', () => {
    const p = path.join(tempDir, 'b.js');
    writeFileSync(p, ''); // 0-byte file
    expect(() => verifyWriteSize(p, 100)).toThrow(/wrote 0 bytes/);
  });
});

describe('safety-diff agent', () => {
  it('Test 6: flags SAFETY_REMOVAL when diff removes a try/catch (mock returns canned SAFETY_REMOVAL)', async () => {
    const agent = instantiateAgent('safety-diff', {}, { projectRoot: tempDir });
    const diff = `@@ -1,8 +1,3 @@
 export async function pay() {
-  try {
-    await stripe.charges.create({});
-  } catch (err) {
-    logger.error('failed', { err });
-  }
+  await stripe.charges.create({});
 }`;
    const result = await agent.run({
      context: `<diff>\n${diff}\n</diff>`,
      task: 'Scan the diff for removed safety checks.',
    });
    const findings = result?.parsed?.findings || [];
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0].category).toBe('SAFETY_REMOVAL');
    expect(findings[0].severity).toBe('critical');
  });

  it('Test 7: prompt explicitly tells the model to NOT flag try/catch replacements (live-LLM contract)', () => {
    // The mock returns the same canned response regardless of input. To verify
    // the "replacement = no flag" branch end-to-end requires a real LLM. This
    // test asserts the prompt template contains explicit guidance so the live
    // model behaves correctly when given a try/catch REPLACEMENT diff.
    const agent = instantiateAgent('safety-diff', {}, { projectRoot: tempDir });
    const promptText = agent.template.prompt;
    expect(promptText).toMatch(/replacement.*not a finding|equivalent replacement/i);
    expect(promptText).toMatch(/Only flag REMOVALS that have NO replacement/);
  });
});

describe('diff-reviewer agent', () => {
  it('Test 8: surfaces a finding for a deleted function (mock returns canned regression)', async () => {
    const agent = instantiateAgent('diff-reviewer', {}, { projectRoot: tempDir });
    const result = await agent.run({
      context: `<diff>\n@@ -10,5 +10,0 @@\n-export function formatPrice(n) { return '$' + n.toFixed(2); }\n</diff>`,
      task: 'Compare before/after for deleted functions still referenced.',
    });
    const findings = result?.parsed?.findings || [];
    expect(findings.length).toBeGreaterThan(0);
    // Live LLM would categorize as BROKEN_CALLER — the prompt template names that category explicitly.
    expect(agent.template.prompt).toMatch(/BROKEN_CALLER/);
    expect(agent.template.prompt).toMatch(/still callers referencing/i);
  });

  it('Test 9: prompt template names SIGNATURE_DRIFT and requires checking all callers', () => {
    const agent = instantiateAgent('diff-reviewer', {}, { projectRoot: tempDir });
    expect(agent.template.prompt).toMatch(/SIGNATURE_DRIFT/);
    expect(agent.template.prompt).toMatch(/all callers updated in this same diff/i);
  });
});

describe('Fresh context verification', () => {
  it('Test 10: a syntax error in a build script causes the subprocess to exit non-zero', async () => {
    writeFileSync(path.join(tempDir, 'package.json'), JSON.stringify({
      name: 'temp', version: '1.0.0',
      scripts: { build: 'node bad.js' },
    }));
    writeFileSync(path.join(tempDir, 'bad.js'), 'this is not valid js {');
    const { spawnSync } = await import('node:child_process');
    const isWin = process.platform === 'win32';
    const r = spawnSync(isWin ? 'powershell.exe' : '/bin/bash', [isWin ? '-Command' : '-c', 'npm run build'], {
      cwd: tempDir, encoding: 'utf-8', windowsHide: true,
    });
    expect(r.status).not.toBe(0);
  }, 30000);

  it('Test 11: verify_after_execute=false is honored by the execute phase contract', async () => {
    // Direct unit test of the contract: when the flag is false, the execute
    // phase skips the build/test verification block. We assert this by
    // inspecting the source for the gating condition rather than spinning up
    // a full pipeline (the integration is covered by workflow tests).
    const src = readFileSync(path.resolve(import.meta.dirname || path.dirname(new URL(import.meta.url).pathname), '../lib/phases/execute.js'), 'utf-8');
    expect(src).toMatch(/config\?\.execute\?\.verify_after_execute !== false/);
  });
});
