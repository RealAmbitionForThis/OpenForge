'use client';

const KEY = 'openforge_active_session_id';

export function getActiveSessionId() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(KEY) || null;
}

export function setActiveSessionId(id) {
  if (typeof window === 'undefined') return;
  if (id) localStorage.setItem(KEY, id);
  else localStorage.removeItem(KEY);
}
