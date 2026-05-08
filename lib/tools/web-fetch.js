import { lookup } from 'node:dns/promises';

const isTestMode = () => process.env.OPENFORGE_TEST_MODE === 'true';

const PRIVATE_IPV4 = [
  /^10\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^169\.254\./,
  /^127\./,
  /^0\./,
];

function isPrivateIPv4(ip) {
  return PRIVATE_IPV4.some((re) => re.test(ip));
}

function isPrivateIPv6(ip) {
  if (ip === '::1') return true;
  if (/^fc/i.test(ip) || /^fd/i.test(ip)) return true;
  if (/^fe80:/i.test(ip)) return true;
  return false;
}

async function isPrivateHost(hostname) {
  if (hostname === 'localhost') return true;
  try {
    const records = await lookup(hostname, { all: true });
    return records.some((r) => (r.family === 4 ? isPrivateIPv4(r.address) : isPrivateIPv6(r.address)));
  } catch {
    return true;
  }
}

// 50KB default — enough for a long doc page or API response without forcing
// the agent to fetch the same URL multiple times in slices.
export async function webFetch({ url, maxChars = 50000, timeout = 30000, allowedHosts = [] }) {
  if (typeof url !== 'string' || !url) throw new Error('web_fetch requires a url');
  let parsed;
  try { parsed = new URL(url); } catch {
    throw new Error('Invalid URL');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`Refused scheme ${parsed.protocol}. Only http(s) allowed.`);
  }
  if (allowedHosts.length === 0 || !allowedHosts.includes(parsed.hostname)) {
    if (await isPrivateHost(parsed.hostname)) {
      throw new Error(`Refused private host ${parsed.hostname}`);
    }
  }

  if (isTestMode()) {
    return {
      url,
      title: 'Mock page',
      content: `Mock fetch result for ${url}. In test mode no real HTTP request is made.`,
      testMode: true,
    };
  }

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'OpenForge/0.1 (local agent)' },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
    return {
      url,
      title: titleMatch ? titleMatch[1] : '',
      content: text.slice(0, maxChars),
    };
  } finally {
    clearTimeout(t);
  }
}

export const webFetchSchema = {
  type: 'function',
  function: {
    name: 'web_fetch',
    description: 'Fetch a URL and return extracted text. Refuses private IPs, file://, and non-http(s) schemes.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Absolute http(s) URL.' },
        maxChars: { type: 'number', description: 'Max chars to return (default 50000).' },
      },
      required: ['url'],
    },
  },
};
