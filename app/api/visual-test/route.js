import { getConfig } from '../../../lib/config/loader.js';
import { getProjectRoot } from '../../../lib/project-root.js';
import { runVisualTesting } from '../../../lib/visual/run.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/visual-test
// Body: { sessionId, manual?: boolean, filesChanged?: string[], taskSummary?: string }
// Streams SSE events. Manual button skips Council 1.
export async function POST(req) {
  let body = {};
  try {
    body = await req.json();
  } catch {
    // empty body is OK
  }
  const { sessionId, manual = false, filesChanged = [], taskSummary = '' } = body;
  if (!sessionId) {
    return Response.json({ ok: false, error: 'sessionId required' }, { status: 400 });
  }

  const config = getConfig();
  const projectRoot = getProjectRoot();

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const emit = (event) => {
        try {
          controller.enqueue(enc.encode(`data: ${JSON.stringify({ ...event, sessionId })}\n\n`));
        } catch {
          // controller closed; subscriber gone
        }
      };
      const keepalive = setInterval(() => {
        try { controller.enqueue(enc.encode(': keepalive\n\n')); } catch {}
      }, 15000);
      const onAbort = () => { clearInterval(keepalive); };
      req.signal.addEventListener('abort', onAbort, { once: true });
      try {
        const result = await runVisualTesting({
          config,
          projectRoot,
          sessionId,
          filesChanged,
          taskSummary,
          emit,
          manual,
        });
        emit({ type: 'visual_testing_done', result });
      } catch (err) {
        emit({ type: 'error', message: err.message });
      } finally {
        clearInterval(keepalive);
        try {
          controller.enqueue(enc.encode('data: [DONE]\n\n'));
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
