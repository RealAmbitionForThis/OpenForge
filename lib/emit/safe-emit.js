// Normalizes the "optional emit callback" pattern. Many lower-level utilities
// (bash, browser, vision-server) accept an optional `emit` arg — they used to
// each hand-roll `typeof emit === 'function' ? emit : () => {}`. This helper
// makes the shape consistent and one-line at every call site.
//
// makeEmitter (lib/sse-emit.js) is a different beast — it owns the SSE stream
// lifecycle. This one just makes an optional callback safe to invoke.
export function safeEmit(fn) {
  return typeof fn === 'function' ? fn : () => {};
}
