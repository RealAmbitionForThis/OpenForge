const queues = new Map();

export function steer(sessionId, message) {
  if (!sessionId || !message) return;
  if (!queues.has(sessionId)) queues.set(sessionId, []);
  queues.get(sessionId).push(message);
}

export function drain(sessionId) {
  if (!queues.has(sessionId)) return [];
  return queues.get(sessionId).splice(0);
}

export function clear(sessionId) {
  queues.delete(sessionId);
}
