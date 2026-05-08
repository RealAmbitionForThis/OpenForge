import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import '../setup.js';
import { validateVisualTestingConfig } from '../../lib/visual/config.js';

let tmp;
let ggufPath;

beforeEach(() => {
  tmp = path.join(os.tmpdir(), 'openforge-vt-cfg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(tmp, { recursive: true });
  ggufPath = path.join(tmp, 'mock-vision.gguf');
  writeFileSync(ggufPath, 'fake gguf bytes');
});
afterEach(() => {
  try { rmSync(tmp, { recursive: true, force: true }); } catch {}
  // Clear potential auth env leaks from auth tests.
  delete process.env.VISUAL_TEST_USER;
  delete process.env.VISUAL_TEST_PASS;
  delete process.env.VISUAL_TEST_TOKEN;
});

const baseConfig = (overrides = {}) => ({
  visual_testing: {
    enabled: true,
    vision_model: 'vision',
    pages: [{ path: '/', name: 'Landing', actions: [] }],
    ...overrides.visual_testing,
  },
  models: {
    profiles: {
      vision: {
        local_path: ggufPath,
        endpoint: 'http://localhost:8081/v1',
        ...overrides.profile,
      },
    },
  },
});

describe('validateVisualTestingConfig', () => {
  it('rejects when vision_model points to a missing profile', () => {
    expect(() =>
      validateVisualTestingConfig({
        visual_testing: { enabled: true, vision_model: 'nope', pages: [{ path: '/', name: 'x', actions: [] }] },
        models: { profiles: {} },
      }, tmp),
    ).toThrow(/profile "nope" which doesn't exist/);
  });

  it('rejects when local_path is missing on the profile', () => {
    expect(() =>
      validateVisualTestingConfig({
        visual_testing: { enabled: true, vision_model: 'vision', pages: [{ path: '/', name: 'x', actions: [] }] },
        models: { profiles: { vision: { endpoint: 'http://localhost:8081/v1' } } },
      }, tmp),
    ).toThrow(/must have local_path set to a GGUF file on disk/);
  });

  it('rejects when local_path file does not exist', () => {
    expect(() =>
      validateVisualTestingConfig(baseConfig({ profile: { local_path: path.join(tmp, 'nope.gguf') } }), tmp),
    ).toThrow(/Model file not found at/);
  });

  it('rejects when pages array is empty', () => {
    expect(() =>
      validateVisualTestingConfig(baseConfig({ visual_testing: { pages: [] } }), tmp),
    ).toThrow(/visual_testing.pages is empty/);
  });

  it('rejects when basic auth env var is missing', () => {
    expect(() =>
      validateVisualTestingConfig(baseConfig({ visual_testing: {
        pages: [{ path: '/', name: 'x', actions: [] }],
        auth: { type: 'basic', username_env: 'VISUAL_TEST_USER', password_env: 'VISUAL_TEST_PASS' },
      } }), tmp),
    ).toThrow(/VISUAL_TEST_USER/);
  });

  it('passes when local_path exists and pages list is non-empty', () => {
    const profile = validateVisualTestingConfig(baseConfig(), tmp);
    expect(profile.local_path).toBe(ggufPath);
    expect(profile._resolvedPath).toBe(ggufPath);
  });
});
