import { getAgentSchema } from './agents/registry.js';

const enc = new TextEncoder();

export function makeEmitter(controller) {
  let closed = false;
  return {
    emit(event) {
      if (closed) return;
      // Attach the template's `schema:` field to agent_start so the chat UI
      // can detect JSON-producing agents and render a structured placeholder
      // while their output streams in.
      if (event && event.type === 'agent_start' && event.schema === undefined) {
        event = { ...event, schema: getAgentSchema(event.name) ?? null };
      }
      try {
        controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`));
      } catch {
        // Client closed the stream — flip closed so future emits no-op.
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
      } catch {
        // Client may have already closed the connection — that's expected.
      }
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
