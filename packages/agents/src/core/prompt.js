const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function injectPlaceholders(template, values) {
  if (!template) return '';
  return template.replace(PLACEHOLDER, (match, key) => {
    const value = values[key];
    if (value === undefined || value === null) return '';
    if (typeof value === 'string') return value;
    return JSON.stringify(value, null, 2);
  });
}

export function listPlaceholders(template) {
  const found = new Set();
  let match;
  PLACEHOLDER.lastIndex = 0;
  while ((match = PLACEHOLDER.exec(template)) !== null) {
    found.add(match[1]);
  }
  return [...found];
}
