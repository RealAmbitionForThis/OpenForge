import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import '../setup.js';
import { getMockClient } from '@openforge/agents';
import { runVisualTesting } from '../../lib/visual/run.js';

let tmp;
let ggufPath;
let mock;

const baseConfig = (overrides = {}) => ({
  llm: {},
  agents: { context_budget: 32000 },
  visual_testing: {
    enabled: true,
    vision_model: 'vision',
    auto_start_server: false,
    max_fix_cycles: 1,
    target: { url: 'http://localhost:3000', wait_after_load: 0 },
    auth: { type: 'none' },
    pages: [{ path: '/', name: 'Landing', actions: [] }],
    checks: ['readability'],
    report: { output: '.forge/visual-report' },
    ...overrides.visual_testing,
  },
  models: {
    profiles: {
      vision: {
        local_path: ggufPath,
        endpoint: 'http://localhost:8081/v1',
        ...overrides.profile,
      },
    },
  },
});

// Stub Playwright surface used by run.js.
function fakePage({ navError = null } = {}) {
  return {
    goto: async () => { if (navError) throw new Error(navError); },
    waitForLoadState: async () => {},
    waitForTimeout: async () => {},
    waitForSelector: async () => {},
    screenshot: async ({ path: p }) => writeFileSync(p, 'fake'),
    click: async () => {},
    fill: async () => {},
    hover: async () => {},
    evaluate: async () => {},
    keyboard: { press: async () => {} },
    url: () => 'http://localhost:3000/',
  };
}
const fakeBrowser = { close: async () => {} };
const fakeContext = { setExtraHTTPHeaders: async () => {} };

beforeEach(() => {
  tmp = path.join(os.tmpdir(), 'openforge-vt-run-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(tmp, { recursive: true });
  ggufPath = path.join(tmp, 'mock-vision.gguf');
  writeFileSync(ggufPath, 'fake gguf');
  mock = getMockClient();
  mock.clearOverrides();
});
afterEach(() => {
  try { rmSync(tmp, { recursive: true, force: true }); } catch {}
});

const noFindingsAnalyze = async () => ({ page: 'Landing', screenshot: '/x.png', analysis: 'No issues found.', hasIssues: false, error: null });
const oneFindingAnalyze = async (_p, pageName) => ({ page: pageName, screenshot: '/x.png', analysis: 'Submit button looks broken at the top-right.', hasIssues: true, error: null });

describe('runVisualTesting — feature toggle + manual flag', () => {
  it('returns skipped when visual_testing.enabled is false', async () => {
    const result = await runVisualTesting({
      config: { ...baseConfig(), visual_testing: { ...baseConfig().visual_testing, enabled: false } },
      projectRoot: tmp,
      sessionId: 'sess-disabled',
    });
    expect(result.skipped).toBe(true);
  });

  it('manual=true skips Council 1 entirely (proceeds straight to screenshots)', async () => {
    const events = [];
    // No filesChanged — would normally trigger Council 1 to skip.
    mock.setOverride('pragmatist', { findings: [], summary: '', decision: 'skip', position: 'against', confidence: 1, keyPoints: [], newEvidence: [], concessions: [], remainingDisagreement: '', reason: 'should not run' });
    const result = await runVisualTesting({
      config: baseConfig(),
      projectRoot: tmp,
      sessionId: 'sess-manual',
      manual: true,
      filesChanged: [],
      browserOverride: fakeBrowser,
      contextOverride: fakeContext,
      pageOverride: fakePage(),
      analyzeScreenshotFn: noFindingsAnalyze,
      emit: (e) => events.push(e),
    });
    // We never see visual_testing_skipped from Council 1.
    expect(events.find((e) => e.type === 'visual_testing_skipped')).toBeUndefined();
    expect(result.skipped).toBe(false);
  });
});

describe('runVisualTesting — Council 1 (should we run?)', () => {
  it('Council 1 receives only backend files → decides to skip', async () => {
    // Both agents vote skip via override.
    mock.setOverride('advocate', { findings: [], summary: '', decision: 'skip', position: 'against', confidence: 0.8, keyPoints: ['backend only'], newEvidence: ['queue.js, execute.js'], concessions: [], remainingDisagreement: '', reason: 'no UI files touched' });
    mock.setOverride('pragmatist', { findings: [], summary: '', decision: 'skip', position: 'against', confidence: 0.9, keyPoints: ['backend only'], newEvidence: ['no UI files'], concessions: [], remainingDisagreement: '', reason: 'no UI impact' });

    const events = [];
    const result = await runVisualTesting({
      config: baseConfig(),
      projectRoot: tmp,
      sessionId: 'sess-c1-skip',
      filesChanged: ['lib/queue.js', 'lib/execute.js'],
      taskSummary: 'Refactored queue logic',
      analyzeScreenshotFn: noFindingsAnalyze,
      browserOverride: fakeBrowser,
      contextOverride: fakeContext,
      pageOverride: fakePage(),
      emit: (e) => events.push(e),
    });
    expect(result.skipped).toBe(true);
    expect(result.council1?.runVisualTesting).toBe(false);
    expect(events.find((e) => e.type === 'visual_testing_skipped')).toBeTruthy();
  });

  it('Council 1 receives a .jsx file → decides to run', async () => {
    mock.setOverride('advocate', { findings: [], summary: '', decision: 'run', position: 'for', confidence: 0.9, keyPoints: ['jsx changed'], newEvidence: ['MessageList.jsx'], concessions: [], remainingDisagreement: '', reason: 'UI component changed' });
    mock.setOverride('pragmatist', { findings: [], summary: '', decision: 'run', position: 'for', confidence: 0.85, keyPoints: ['jsx changed'], newEvidence: ['MessageList.jsx'], concessions: [], remainingDisagreement: '', reason: 'visible component edit' });

    const result = await runVisualTesting({
      config: baseConfig(),
      projectRoot: tmp,
      sessionId: 'sess-c1-run',
      filesChanged: ['components/MessageList.jsx'],
      taskSummary: 'Tweaked message list spacing',
      browserOverride: fakeBrowser,
      contextOverride: fakeContext,
      pageOverride: fakePage(),
      analyzeScreenshotFn: noFindingsAnalyze,
    });
    expect(result.skipped).toBe(false);
    expect(result.reportPath).toBeTruthy();
  });

  it('Council 1 receives tailwind.config.js → decides to run', async () => {
    mock.setOverride('advocate', { findings: [], summary: '', decision: 'run', position: 'for', confidence: 0.95, keyPoints: ['theme tokens changed'], newEvidence: ['tailwind.config.js'], concessions: [], remainingDisagreement: '', reason: 'global theme change' });
    mock.setOverride('pragmatist', { findings: [], summary: '', decision: 'run', position: 'for', confidence: 0.9, keyPoints: ['theme tokens changed'], newEvidence: ['tailwind.config.js'], concessions: [], remainingDisagreement: '', reason: 'every page may shift' });

    const result = await runVisualTesting({
      config: baseConfig(),
      projectRoot: tmp,
      sessionId: 'sess-c1-tw',
      filesChanged: ['tailwind.config.js'],
      browserOverride: fakeBrowser,
      contextOverride: fakeContext,
      pageOverride: fakePage(),
      analyzeScreenshotFn: noFindingsAnalyze,
    });
    expect(result.skipped).toBe(false);
  });
});

describe('runVisualTesting — Council 2 (triage)', () => {
  it('zero raw findings → Council 2 not convened, no fix cycle', async () => {
    const events = [];
    const result = await runVisualTesting({
      config: baseConfig(),
      projectRoot: tmp,
      sessionId: 'sess-c2-zero',
      manual: true,
      browserOverride: fakeBrowser,
      contextOverride: fakeContext,
      pageOverride: fakePage(),
      analyzeScreenshotFn: noFindingsAnalyze,
      emit: (e) => events.push(e),
    });
    expect(events.find((e) => e.type === 'visual_council_start' && e.label === 'findings_triage')).toBeUndefined();
    expect(events.find((e) => e.type === 'visual_testing_no_findings')).toBeTruthy();
    expect(result.fixed).toEqual([]);
  });

  it('council dismisses 1 of 3 findings → only 2 go to fix cycle', async () => {
    // Each agent votes per-finding. Council aggregates by majority.
    const verdictResponse = (verdicts) => ({
      findings: [], summary: '', position: 'for', confidence: 1, keyPoints: [], newEvidence: [], concessions: [], remainingDisagreement: '',
      verdicts,
    });
    mock.setOverride('advocate', verdictResponse({ '1': 'fix', '2': 'fix', '3': 'dismiss' }));
    mock.setOverride('attacker', verdictResponse({ '1': 'fix', '2': 'fix', '3': 'dismiss' }));
    mock.setOverride('ux-reviewer', verdictResponse({ '1': 'fix', '2': 'fix', '3': 'dismiss' }));
    mock.setOverride('accessibility', verdictResponse({ '1': 'fix', '2': 'fix', '3': 'dismiss' }));
    mock.setOverride('pragmatist', verdictResponse({ '1': 'fix', '2': 'fix', '3': 'dismiss' }));
    // Post-fix: pretend everything passed.
    // (Run.js calls Council 3 only if remaining findings exist after retest. Make
    // retest return zero findings so we don't enter Council 3.)
    let analyzeCallCount = 0;
    const analyze = async (_p, pageName) => {
      analyzeCallCount++;
      // First three calls (initial scan): three pages with issues. Returning
      // hasIssues=true on each; Council 2 will dismiss the 3rd, fix others.
      // After fix loop runs the coder, retest comes back clean.
      if (analyzeCallCount <= 3) {
        return { page: pageName, screenshot: '/x.png', analysis: 'Submit button looks broken in the center.', hasIssues: true, error: null };
      }
      return { page: pageName, screenshot: '/x.png', analysis: 'No issues found.', hasIssues: false, error: null };
    };

    const result = await runVisualTesting({
      config: { ...baseConfig(), visual_testing: { ...baseConfig().visual_testing, pages: [
        { path: '/a', name: 'PageA', actions: [] },
        { path: '/b', name: 'PageB', actions: [] },
        { path: '/c', name: 'PageC', actions: [] },
      ] } },
      projectRoot: tmp,
      sessionId: 'sess-c2-dismiss-' + Math.random().toString(36).slice(2, 6),
      manual: true,
      browserOverride: fakeBrowser,
      contextOverride: fakeContext,
      pageOverride: fakePage(),
      analyzeScreenshotFn: analyze,
    });
    expect(result.dismissed).toHaveLength(1);
    expect(result.fixed.length + result.deferred.length).toBeGreaterThanOrEqual(2);
  });

  it('council defers all → no fix cycle, all in deferred section', async () => {
    // Two pages × initial+final screenshot = 4 findings. All vote defer.
    const allDeferred = (count) => {
      const verdicts = {};
      for (let i = 1; i <= count; i++) verdicts[String(i)] = 'defer';
      return { findings: [], summary: '', position: 'for', confidence: 1, keyPoints: [], newEvidence: [], concessions: [], remainingDisagreement: '', verdicts };
    };
    for (const a of ['advocate', 'attacker', 'ux-reviewer', 'accessibility', 'pragmatist']) {
      mock.setOverride(a, allDeferred(4));
    }
    const analyze = async (_p, pageName) => {
      return { page: pageName, screenshot: '/x.png', analysis: 'Card spacing looks ugly in the bottom-left.', hasIssues: true, error: null };
    };
    const result = await runVisualTesting({
      config: { ...baseConfig(), visual_testing: { ...baseConfig().visual_testing, pages: [
        { path: '/a', name: 'PageA', actions: [] },
        { path: '/b', name: 'PageB', actions: [] },
      ] } },
      projectRoot: tmp,
      sessionId: 'sess-c2-defer-' + Math.random().toString(36).slice(2, 6),
      manual: true,
      browserOverride: fakeBrowser,
      contextOverride: fakeContext,
      pageOverride: fakePage(),
      analyzeScreenshotFn: analyze,
    });
    expect(result.deferred.length).toBe(4);
    expect(result.fixed.length).toBe(0);
    expect(result.unresolved.length).toBe(0);
  });
});
