// analyze.js routes through the vision-analyzer agent + the vision profile.
// In test mode, the mock LLM client dispatches by agent.template.name. We use
// per-agent overrides to inject canned vision-model responses.
import { describe, it, expect, beforeEach } from 'vitest';
import '../setup.js';
import { getMockClient } from '@openforge/agents';
import { analyzeScreenshot } from '../../lib/visual/analyze.js';

const fakeRead = () => Buffer.from('FAKEPNGBYTES');
let mock;

beforeEach(() => {
  mock = getMockClient();
  mock.clearOverrides();
});

describe('analyzeScreenshot', () => {
  it('returns hasIssues=true when content mentions a severity word', async () => {
    mock.setOverride('vision-analyzer', 'Submit button looks broken at the top-right.');
    const result = await analyzeScreenshot('/x.png', 'Landing', ['readability'], 'http://localhost:8081/v1', {
      readFile: fakeRead,
    });
    expect(result.hasIssues).toBe(true);
    expect(result.error).toBeNull();
    expect(result.page).toBe('Landing');
  });

  it('returns hasIssues=false when content says "no issues found"', async () => {
    mock.setOverride('vision-analyzer', 'No issues found.');
    const result = await analyzeScreenshot('/x.png', 'Settings', [], 'http://localhost:8081/v1', { readFile: fakeRead });
    expect(result.hasIssues).toBe(false);
    expect(result.error).toBeNull();
  });

  it('flags responses missing severity words as analysis error', async () => {
    mock.setOverride('vision-analyzer', 'Looks decent overall.');
    const result = await analyzeScreenshot('/x.png', 'Chat', [], 'http://localhost:8081/v1', { readFile: fakeRead });
    expect(result.error).toMatch(/severity words/);
  });

  it('readFile failure surfaces as a non-fatal error result', async () => {
    const result = await analyzeScreenshot('/x.png', 'Chat', [], 'http://localhost:8081/v1', {
      readFile: () => { throw new Error('ENOENT'); },
    });
    expect(result.error).toMatch(/Could not read screenshot/);
    expect(result.hasIssues).toBe(false);
  });
});
