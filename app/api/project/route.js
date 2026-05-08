import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { getProjectRoot, getIncludeDirs, resetProjectRoot } from '../../../lib/project-root.js';
import { writeProjectConfig } from '../../../lib/project-config.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function detectFromPackageJson(root) {
  const pkgPath = path.join(root, 'package.json');
  if (!existsSync(pkgPath)) return {};
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    let framework = null;
    if (deps.next) framework = 'next.js';
    else if (deps.express) framework = 'express';
    else if (deps['react-native']) framework = 'react-native';
    else if (deps.react) framework = 'react';
    let testFramework = null;
    if (deps.vitest) testFramework = 'vitest';
    else if (deps.jest) testFramework = 'jest';
    else if (deps.mocha) testFramework = 'mocha';
    return { language: 'javascript', framework, testFramework, name: pkg.name };
  } catch {
    return {};
  }
}

export async function GET() {
  const root = getProjectRoot();
  const includeDirs = getIncludeDirs();
  const info = detectFromPackageJson(root);
  return Response.json({ root, includeDirs, ...info });
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const { root, includeDirs } = body || {};
  const result = writeProjectConfig({ root, includeDirs });
  if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
  // Force getProjectRoot() to re-read on next call so the change takes effect
  // for subsequent API requests without a server restart.
  resetProjectRoot();
  const info = detectFromPackageJson(result.config.root);
  return Response.json({ root: result.config.root, includeDirs: result.config.includeDirs, ...info });
}
