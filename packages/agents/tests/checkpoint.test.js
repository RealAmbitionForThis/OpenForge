import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import './setup.js';
import { saveCheckpoint, loadCheckpoint, saveArtifact, loadArtifact, hasCheckpoint, atomicWrite } from '../src/index.js';

let projectRoot;

beforeEach(() => {
  projectRoot = path.join(os.tmpdir(), 'openforge-cp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(projectRoot, { recursive: true });
});

afterEach(() => {
  try { rmSync(projectRoot, { recursive: true, force: true }); } catch {}
});

describe('Checkpoint round-trip', () => {
  it('saves and loads state.json', () => {
    saveCheckpoint(projectRoot, 'sess1', { sessionId: 'sess1', currentPhase: 1 });
    const r = loadCheckpoint(projectRoot, 'sess1');
    expect(r.sessionId).toBe('sess1');
    expect(r.currentPhase).toBe(1);
  });

  it('saves and loads per-phase artifacts', () => {
    saveArtifact(projectRoot, 'sess1', 'understand', { language: 'js' });
    const r = loadArtifact(projectRoot, 'sess1', 'understand');
    expect(r.language).toBe('js');
  });

  it('hasCheckpoint reports correctly', () => {
    expect(hasCheckpoint(projectRoot, 'sess1')).toBe(false);
    saveCheckpoint(projectRoot, 'sess1', {});
    expect(hasCheckpoint(projectRoot, 'sess1')).toBe(true);
  });

  it('isolates checkpoints by sessionId (anti-leak)', () => {
    saveCheckpoint(projectRoot, 'A', { from: 'A' });
    saveCheckpoint(projectRoot, 'B', { from: 'B' });
    expect(loadCheckpoint(projectRoot, 'A').from).toBe('A');
    expect(loadCheckpoint(projectRoot, 'B').from).toBe('B');
  });
});

describe('atomicWrite', () => {
  it('writes the final file atomically (no .tmp leftover on success)', () => {
    const file = path.join(projectRoot, 'sub', 'dir', 'out.json');
    atomicWrite(file, '{"ok":true}');
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf-8')).toBe('{"ok":true}');
    expect(existsSync(file + '.tmp')).toBe(false);
  });
});
