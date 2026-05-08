const isTestMode = () => process.env.OPENFORGE_TEST_MODE === 'true';

const TEST_RESPONSES = {
  default: [
    { title: 'Best practices for Express error handling', url: 'https://example.test/express-errors', snippet: 'Use centralized error middleware and async wrappers...' },
    { title: 'Race conditions in Node.js HTTP servers', url: 'https://example.test/race-conditions', snippet: 'Concurrent requests sharing mutable state cause check-then-act bugs...' },
  ],
};

export async function webSearch({ query, endpoint, maxResults = 5 }) {
  if (isTestMode()) {
    return { results: TEST_RESPONSES.default.slice(0, maxResults), testMode: true };
  }
  if (!endpoint) throw new Error('web_search requires search.endpoint in config');
  const params = new URLSearchParams({ q: query, format: 'json' });
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`${endpoint}?${params}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Search returned HTTP ${res.status}`);
    const data = await res.json();
    return {
      results: (data.results || []).slice(0, maxResults).map((r) => ({
        title: r.title,
        url: r.url,
        snippet: r.content || r.snippet || '',
      })),
    };
  } finally {
    clearTimeout(t);
  }
}

export const webSearchSchema = {
  type: 'function',
  function: {
    name: 'web_search',
    description: 'Search the web for documentation, best practices, or examples. Returns up to maxResults entries.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Specific search query.' },
        maxResults: { type: 'number', description: 'Max results (default 5).' },
      },
      required: ['query'],
    },
  },
};
