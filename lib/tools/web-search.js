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

let lastSearchTime = 0;

export async function webSearch({ query, maxResults = 5 }) {
  if (isTestMode()) {
    return { results: TEST_RESPONSES.default.slice(0, maxResults), testMode: true };
  }

  const now = Date.now();
  if (now - lastSearchTime < 1000) {
    await new Promise(r => setTimeout(r, 1000 - (now - lastSearchTime)));
  }
  lastSearchTime = Date.now();

  const params = new URLSearchParams({ q: query });
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?${params}`, {
      method: 'POST',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      if (res.status === 429) throw new Error('Search rate limited by DuckDuckGo. Wait before retrying.');
      throw new Error(`Search returned HTTP ${res.status}. Try a different query.`);
    }
    const html = await res.text();
    const results = parseDDGResults(html, maxResults);
    if (results.length === 0) {
      return { results: [], warning: 'web_search returned no results. DuckDuckGo may be rate-limiting. Try a different query or skip web search.' };
    }
    return { results };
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
