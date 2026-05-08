const enc = new TextEncoder();

export function makeEmitter(controller) {
  let closed = false;
  return {
    emit(event) {
      if (closed) return;
      try {
        controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`));
      } catch {
        closed = true;
      }
    },
    keepalive() {
      if (closed) return;
      try {
        controller.enqueue(enc.encode(`: keepalive\n\n`));
      } catch {
        closed = true;
      }
    },
    done() {
      if (closed) return;
      try {
        controller.enqueue(enc.encode(`data: [DONE]\n\n`));
        controller.close();
      } catch {}
      closed = true;
    },
    isClosed() {
      return closed;
    },
  };
}

export const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  'Connection': 'keep-alive',
  'X-Accel-Buffering': 'no',
};
