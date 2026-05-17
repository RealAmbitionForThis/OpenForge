'use client';

const isDebug = typeof localStorage !== 'undefined' && localStorage.getItem('openforge_debug') === 'true';

export const clog = {
  warn: (...args) => { if (isDebug) console.warn(...args); },
  info: (...args) => { if (isDebug) console.info(...args); },
  error: console.error.bind(console),
};
