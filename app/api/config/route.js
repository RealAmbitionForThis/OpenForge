import { existsSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { getConfig, writeConfig } from '../../../lib/config/loader.js';
import { getProjectRoot } from '../../../lib/project-root.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  const url = new URL(request.url);
  const checkPath = url.searchParams.get('check_path');
  if (checkPath) {
    const root = getProjectRoot();
    const abs = isAbsolute(checkPath) ? checkPath : join(root, checkPath);
    return Response.json({ exists: existsSync(abs) });
  }
  return Response.json(getConfig());
}

export async function PUT(request) {
  let body;
  try { body = await request.json(); } catch { body = {}; }
  if (!body || typeof body !== 'object') {
    return Response.json({ error: 'request body must be an object of updates' }, { status: 400 });
  }
  try {
    const next = writeConfig(body);
    return Response.json({ ok: true, config: next });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
