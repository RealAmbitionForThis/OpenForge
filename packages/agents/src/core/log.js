function emit(level, agent, msg, data) {
  const record = { ts: new Date().toISOString(), level, agent, msg, ...data };
  const line = JSON.stringify(record);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export function createLogger(agent) {
  return {
    info: (msg, data = {}) => emit('info', agent, msg, data),
    warn: (msg, data = {}) => emit('warn', agent, msg, data),
    error: (msg, data = {}) => emit('error', agent, msg, data),
    debug: (msg, data = {}) => emit('debug', agent, msg, data),
  };
}
