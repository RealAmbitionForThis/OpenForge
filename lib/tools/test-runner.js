import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { defaultConfig } from '../config/defaults.js';

export function detectTestFramework(projectRoot) {
  const pkgPath = path.join(projectRoot, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      if (deps.vitest) return { framework: 'vitest', command: 'npx vitest run' };
      if (deps.jest) return { framework: 'jest', command: 'npx jest' };
      if (deps.mocha) return { framework: 'mocha', command: 'npx mocha' };
      if (pkg.scripts?.test && pkg.scripts.test !== 'echo "Error: no test specified" && exit 1') {
        return { framework: 'custom', command: 'npm test' };
      }
    } catch {}
  }
  if (existsSync(path.join(projectRoot, 'vitest.config.js')) || existsSync(path.join(projectRoot, 'vitest.config.ts'))) {
    return { framework: 'vitest', command: 'npx vitest run' };
  }
  if (existsSync(path.join(projectRoot, 'jest.config.js'))) {
    return { framework: 'jest', command: 'npx jest' };
  }
  if (existsSync(path.join(projectRoot, 'pytest.ini')) || existsSync(path.join(projectRoot, 'pyproject.toml'))) {
    return { framework: 'pytest', command: 'pytest' };
  }
  return { framework: 'none', command: null };
}

export function testRunner({ command, projectRoot, timeout }) {
  timeout = timeout ?? defaultConfig.tools.test_runner.timeout;
  const detected = detectTestFramework(projectRoot);
  const cmdToRun = command || detected.command;
  if (!cmdToRun) {
    return { ok: false, framework: 'none', error: 'No test framework detected and no explicit command provided.' };
  }
  try {
    const stdout = execSync(cmdToRun, {
      cwd: projectRoot,
      encoding: 'utf-8',
      shell: true,
      timeout,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
    });
    return { ok: true, framework: detected.framework, command: cmdToRun, stdout };
  } catch (err) {
    return {
      ok: false,
      framework: detected.framework,
      command: cmdToRun,
      exitCode: err.status ?? 1,
      stdout: err.stdout?.toString?.() || '',
      stderr: err.stderr?.toString?.() || err.message,
    };
  }
}

export const testRunnerSchema = {
  type: 'function',
  function: {
    name: 'test_runner',
    description: 'Run the project test suite. Auto-detects vitest/jest/mocha/pytest. Override with `command`.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Optional explicit test command.' },
        timeout: { type: 'number', description: `Timeout in ms (default ${defaultConfig.tools.test_runner.timeout}).` },
      },
    },
  },
};
