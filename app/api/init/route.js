import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { defaultConfig } from '../../../lib/config/defaults.js';
import { getProjectRoot } from '../../../lib/project-root.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const root = getProjectRoot();
  const configPath = path.join(root, 'forge.config.yaml');

  if (existsSync(configPath)) {
    return Response.json({ error: 'forge.config.yaml already exists' }, { status: 400 });
  }

  const config = JSON.parse(JSON.stringify(defaultConfig));
  if (body.endpoint) config.llm.endpoint = body.endpoint;
  if (body.model) config.llm.model = body.model;

  try {
    writeFileSync(configPath, yaml.dump(config, { lineWidth: 120 }), 'utf-8');
    const dotForge = path.join(root, '.forge');
    if (!existsSync(dotForge)) mkdirSync(dotForge, { recursive: true });
    const ctxPath = path.join(dotForge, 'context.md');
    if (!existsSync(ctxPath)) {
      writeFileSync(ctxPath, '# Project context\n\nAdd team-specific knowledge here.\n', 'utf-8');
    }
    delete globalThis.__openforgeConfig;
    return Response.json({ ok: true, configPath });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
