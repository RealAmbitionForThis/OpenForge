import { describe, it, expect } from 'vitest';
import '../setup.js';
import { webFetch } from '../../lib/tools/web-fetch.js';

describe('webFetch SSRF guards', () => {
  it('rejects file:// scheme', async () => {
    await expect(webFetch({ url: 'file:///etc/passwd' })).rejects.toThrow(/scheme/);
  });

  it('rejects ftp://', async () => {
    await expect(webFetch({ url: 'ftp://example.com/file' })).rejects.toThrow(/scheme/);
  });

  it('rejects localhost when not allowlisted', async () => {
    await expect(webFetch({ url: 'http://localhost:4444/' })).rejects.toThrow(/private/);
  });

  it('rejects malformed urls', async () => {
    await expect(webFetch({ url: 'not a url' })).rejects.toThrow(/Invalid URL/);
  });
});
