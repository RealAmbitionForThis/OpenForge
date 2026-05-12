import { getConfig } from '../../../lib/config/loader.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const config = getConfig();
  const endpoint = config.llm?.endpoint || 'http://localhost:8080/v1';
  try {
    const res = await fetch(`${endpoint}/models`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const models = (data.data || []).map(m => m.id);
    return Response.json({ models, endpoint });
  } catch (err) {
    return Response.json({ models: [], endpoint, error: err.message }, { status: 502 });
  }
}
