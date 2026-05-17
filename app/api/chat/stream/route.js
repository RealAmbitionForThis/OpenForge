import { makeEmitter, SSE_HEADERS } from '../../../../lib/sse-emit.js';
import { readEventsAfter } from '../../../../lib/sessions/event-log.js';
import { getEventBus } from '../../../../lib/pipeline/event-bus.js';
import { EVENT } from '../../../../lib/constants/events.js';
import { TIMING } from '../../../../lib/constants/timing.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('sessionId');
  const lastSeq = parseInt(url.searchParams.get('lastSeq') || '0', 10);

  if (!sessionId) {
    return Response.json({ error: 'sessionId required' }, { status: 400 });
  }

  const stream = new ReadableStream({
    start(controller) {
      const emitter = makeEmitter(controller);
      const buffer = [];
      let flushing = false;
      let currentSeq = lastSeq;

      // Subscribe FIRST to avoid missing events between file read and live stream
      const bus = getEventBus();
      const unsub = bus.subscribe(sessionId, (event) => {
        if (!flushing) {
          buffer.push(event);
          return;
        }
        if (event.seq <= currentSeq) return;
        currentSeq = event.seq;
        emitter.emit(event);
        if (event.type === EVENT.DONE) {
          unsub();
          clearInterval(keepalive);
          emitter.done();
        }
      });

      // Replay past events from NDJSON file
      const { events: past, lastSeq: fileSeq } = readEventsAfter(sessionId, lastSeq);
      currentSeq = fileSeq;
      let doneInReplay = false;
      for (const event of past) {
        emitter.emit(event);
        if (event.type === EVENT.DONE) {
          doneInReplay = true;
          break;
        }
      }

      if (doneInReplay) {
        unsub();
        emitter.done();
        return;
      }

      // Flush buffered live events that arrived during replay
      flushing = true;
      for (const event of buffer) {
        if (event.seq <= currentSeq) continue;
        currentSeq = event.seq;
        emitter.emit(event);
        if (event.type === EVENT.DONE) {
          unsub();
          emitter.done();
          return;
        }
      }
      buffer.length = 0;

      // Now live — future events handled by the subscription callback
      const keepalive = setInterval(() => {
        if (!emitter.isClosed()) emitter.keepalive();
      }, TIMING.SSE_KEEPALIVE_MS);

      const onAbort = () => {
        unsub();
        clearInterval(keepalive);
        emitter.done();
      };
      request.signal.addEventListener('abort', onAbort, { once: true });
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
