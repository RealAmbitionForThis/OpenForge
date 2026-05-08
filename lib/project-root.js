import path from 'node:path';
import { readProjectConfig, clearProjectConfig } from './project-config.js';

let cached = null;

// Precedence: OPENFORGE_PROJECT env var (deploy-time pin) > .forge/project.json
// (user picked via UI) > process.cwd() (dev fallback).
export function getProjectRoot() {
  if (cached) return cached;
  const fromEnv = process.env.OPENFORGE_PROJECT;
  if (fromEnv) {
    cached = path.resolve(fromEnv);
    return cached;
  }
  const fromConfig = readProjectConfig();
  if (fromConfig?.root) {
    cached = fromConfig.root;
    return cached;
  }
  cached = process.cwd();
  return cached;
}

export function getIncludeDirs() {
  const fromConfig = readProjectConfig();
  return fromConfig?.includeDirs || [];
}

export function resetProjectRoot() {
  cached = null;
  clearProjectConfig();
}
