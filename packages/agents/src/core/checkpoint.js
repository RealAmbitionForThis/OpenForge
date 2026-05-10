import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync, unlinkSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function ensureDir(dir) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

export function atomicWrite(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(tmpPath, data, 'utf-8');
  try {
    renameSync(tmpPath, filePath);
  } catch (err) {
    if (err.code === 'EXDEV') {
      copyFileSync(tmpPath, filePath);
      unlinkSync(tmpPath);
    } else {
      try { unlinkSync(tmpPath); } catch {}
      throw err;
    }
  }
}

function checkpointDir(projectRoot, sessionId) {
  return path.join(projectRoot, '.forge', 'checkpoints', sessionId);
}

export function saveCheckpoint(projectRoot, sessionId, state) {
  const dir = checkpointDir(projectRoot, sessionId);
  ensureDir(dir);
  ensureDir(path.join(dir, 'artifacts'));
  ensureDir(path.join(dir, 'graduated'));
  ensureDir(path.join(dir, 'file-backups'));
  atomicWrite(path.join(dir, 'state.json'), JSON.stringify(state, null, 2));
}

export function loadCheckpoint(projectRoot, sessionId) {
  const file = path.join(checkpointDir(projectRoot, sessionId), 'state.json');
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, 'utf-8'));
}

export function saveArtifact(projectRoot, sessionId, phaseName, artifact) {
  const dir = path.join(checkpointDir(projectRoot, sessionId), 'artifacts');
  ensureDir(dir);
  atomicWrite(path.join(dir, `${phaseName}.json`), JSON.stringify(artifact, null, 2));
}

export function loadArtifact(projectRoot, sessionId, phaseName) {
  const file = path.join(checkpointDir(projectRoot, sessionId), 'artifacts', `${phaseName}.json`);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, 'utf-8'));
}

export function saveGraduated(projectRoot, sessionId, phaseName, summary) {
  const dir = path.join(checkpointDir(projectRoot, sessionId), 'graduated');
  ensureDir(dir);
  atomicWrite(path.join(dir, `${phaseName}.json`), JSON.stringify(summary, null, 2));
}

export function loadGraduated(projectRoot, sessionId, phaseName) {
  const file = path.join(checkpointDir(projectRoot, sessionId), 'graduated', `${phaseName}.json`);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, 'utf-8'));
}

export function listCheckpoints(projectRoot) {
  const root = path.join(projectRoot, '.forge', 'checkpoints');
  if (!existsSync(root)) return [];
  return readdirSync(root).filter((name) => existsSync(path.join(root, name, 'state.json')));
}

export function hasCheckpoint(projectRoot, sessionId) {
  return existsSync(path.join(checkpointDir(projectRoot, sessionId), 'state.json'));
}

export function clearCheckpoint(projectRoot, sessionId) {
  const dir = checkpointDir(projectRoot, sessionId);
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
}
