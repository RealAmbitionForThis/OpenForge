import { listTemplateNames } from '../../../lib/agents/registry.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const names = listTemplateNames();
  return Response.json({ count: names.length, templates: names });
}
