const isTestMode = () => process.env.OPENFORGE_TEST_MODE === 'true';

const TEST_RESPONSES = {
  default: [
    { title: 'Best practices for Express error handling', url: 'https://example.test/express-errors', snippet: 'Use centralized error middleware and async wrappers...' },
    { title: 'Race conditions in Node.js HTTP servers', url: 'https://example.test/race-conditions', snippet: 'Concurrent requests sharing mutable state cause check-then-act bugs...' },
  ],
};

function parseDDGResults(html, maxResults) {
  const results = [];
  const linkPattern = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetPattern = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

  const links = [...html.matchAll(linkPattern)];
  const snippets = [...html.matchAll(snippetPattern)];

  for (let i = 0; i < Math.min(links.length, maxResults); i++) {
    let url = links[i][1] || '';
    const uddg = url.match(/[?&]uddg=([^&]+)/);
    if (uddg) url = decodeURIComponent(uddg[1]);

    const title = (links[i][2] || '').replace(/<[^>]+>/g, '').trim();
    const snippet = (snippets[i]?.[1] || '').replace(/<[^>]+>/g, '').trim();
    if (url && title) {
      results.push({ title, url, snippet });
    }
  }
  return results;
}

export async function webSearch({ query, maxResults = 5 }) {
  if (isTestMode()) {
    return { results: TEST_RESPONSES.default.slice(0, maxResults), testMode: true };
  }

  const params = new URLSearchParams({ q: query });
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?${params}`, {
      method: 'POST',
      headers: {
        'User-Agent': 'OpenForge/0.1 (local agent)',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`Search returned HTTP ${res.status}`);
    const html = await res.text();
    return { results: parseDDGResults(html, maxResults) };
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
