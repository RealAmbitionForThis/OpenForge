import { writeFileSync, renameSync, copyFileSync, unlinkSync, mkdirSync, existsSync, openSync, readSync, closeSync, statSync, readFileSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function ensureDir(dir) {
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

export function readJSON(filePath, fallback = null) {
  if (!existsSync(filePath)) return fallback;
  try {
    return JSON.parse(readFileSync(filePath, 'utf-8'));
  } catch {
    return fallback;
  }
}

export function writeJSON(filePath, value) {
  atomicWrite(filePath, JSON.stringify(value, null, 2));
}

export function isBinary(filePath) {
  try {
    const buffer = Buffer.alloc(512);
    const fd = openSync(filePath, 'r');
    const bytesRead = readSync(fd, buffer, 0, 512, 0);
    closeSync(fd);
    for (let i = 0; i < bytesRead; i++) {
      if (buffer[i] === 0) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function fileSize(filePath) {
  try { return statSync(filePath).size; } catch { return 0; }
}
