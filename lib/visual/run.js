// runVisualTesting orchestrates: Council 1 (gating) → validate config → start
// vision server → launch browser → authenticate → screenshot all pages →
// vision-model analysis → Council 2 (triage findings) → fix-and-retest cycle
// → Council 3 (after-fix verdict) → compile report → kill server.
//
// All side-effects (server spawn, browser launch) live in their own modules
// and accept injected dependencies for tests.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { instantiateAgent } from '../agents/registry.js';
import { agenticLoop, getClient, getTokenMonitor, isTestMode, mechanicalCompact } from '@openforge/agents';
import { executeTool, getToolSchemas, TOOL_NAMES } from '../tools/registry.js';
import { validateVisualTestingConfig } from './config.js';
import { startVisionServer, waitForServer, stopVisionServer } from './vision-server.js';
import { launchBrowser } from './browser.js';
import { handleAuth } from './auth.js';
import { testPage } from './pages.js';
import { analyzeScreenshot } from './analyze.js';
import { compileReport } from './report.js';
import {
  runShouldWeRunCouncil,
  runFindingsTriageCouncil,
  runPostFixCouncil,
} from './councils.js';

function emitNoop() {}

export async function runVisualTesting({
  config,
  projectRoot,
  sessionId,
  filesChanged = [],
  taskSummary = '',
  emit = emitNoop,
  manual = false,
  // Test injection points.
  spawnFn,
  fetchFn,
  chromium,
  browserOverride,
  pageOverride,
  contextOverride,
  testPageFn,
  analyzeScreenshotFn,
  visionEndpointOverride,
  skipServerLifecycle = false,
}) {
  if (!config?.visual_testing?.enabled && !manual) {
    return { skipped: true, reason: 'visual_testing.enabled is false' };
  }

  if (!manual) {
    const shouldRun = await runShouldWeRunCouncil({
      filesChanged,
      taskSummary,
      sessionId,
      config,
      projectRoot,
      emit,
    });
    if (!shouldRun.runVisualTesting) {
      emit({ type: 'visual_testing_skipped', reason: shouldRun.reason });
      return { skipped: true, reason: shouldRun.reason, council1: shouldRun };
    }
  }

  const profile = validateVisualTestingConfig(config, projectRoot);

  const outputDir = join(
    projectRoot,
    config.visual_testing?.report?.output || '.forge/visual-report',
  );
  const screenshotDir = join(outputDir, 'screenshots');
  mkdirSync(screenshotDir, { recursive: true });

  let visionServer = null;
  let browser = browserOverride || null;
  let context = contextOverride || null;
  let page = pageOverride || null;
  const visionEndpoint = visionEndpointOverride || profile.endpoint || 'http://localhost:8081/v1';


  try {
    if (!skipServerLifecycle && config.visual_testing?.auto_start_server !== false) {
      visionServer = startVisionServer(profile, spawnFn ? { spawnFn } : {});
      await waitForServer(visionEndpoint, {
        ...(fetchFn ? { fetchFn } : {}),
        emit,
        proc: visionServer.proc,
      });
    }

    if (!browser) {
      const launched = await launchBrowser(chromium ? { chromium } : {});
      browser = launched.browser;
      context = launched.context;
      page = launched.page;
    }

    const auth = config.visual_testing?.auth;
    if (auth && auth.type !== 'none') {
      await handleAuth(auth, page, context, config.visual_testing.target?.url, projectRoot);
    }

    const allResults = [];
    const targetUrl = config.visual_testing?.target?.url || 'http://localhost:3000';
    const waitAfterLoad = config.visual_testing?.target?.wait_after_load || 2000;
    const _testPage = testPageFn || testPage;
    const _analyze = analyzeScreenshotFn || analyzeScreenshot;
    const checks = config.visual_testing?.checks || [];

    for (const pageConfig of config.visual_testing.pages) {
      emit({ type: 'visual_testing_page_start', page: pageConfig.name });
      const screenshots = await _testPage(
        page,
        pageConfig,
        targetUrl,
        screenshotDir,
        waitAfterLoad,
      );
      for (const ss of screenshots) {
        if (!ss.path) {
          allResults.push({ page: ss.name, error: ss.error, hasIssues: false });
          continue;
        }
        if (
          ss.name.endsWith('-initial') ||
          ss.name.endsWith('-final') ||
          !ss.name.endsWith('-fail')
        ) {
          // Analyze only initial/final + named action screenshots; skip fail markers.
          if (ss.name.endsWith('-action-') || /-action-\d+-fail$/.test(ss.name)) continue;
          const analysis = await _analyze(ss.path, pageConfig.name, checks, visionEndpoint);
          emit({ type: 'visual_testing_screenshot', page: pageConfig.name, screenshot: ss.name, hasIssues: analysis.hasIssues });
          allResults.push(analysis);
        }
      }
    }

    const rawFindings = allResults.filter((r) => r.hasIssues);
    let toFix = [];
    let toDefer = [];
    let dismissed = [];
    let councilLog = '';

    if (rawFindings.length > 0) {
      const triage = await runFindingsTriageCouncil({
        rawFindings,
        sessionId,
        config,
        projectRoot,
        emit,
      });
      toFix = triage.findings.filter((f) => f.verdict === 'fix');
      toDefer = triage.findings.filter((f) => f.verdict === 'defer');
      dismissed = triage.findings.filter((f) => f.verdict === 'dismiss');
      councilLog += triage.debateLog;
    } else {
      emit({ type: 'visual_testing_no_findings' });
    }

    let unresolved = [];
    let postFixVerdicts = [];
    if (toFix.length > 0) {
      const fixCycleResult = await runFixAndRetestCycle({
        findingsToFix: toFix,
        config,
        sessionId,
        projectRoot,
        page,
        screenshotDir,
        visionEndpoint,
        checks,
        emit,
        testPageFn: _testPage,
        analyzeScreenshotFn: _analyze,
      });

      if (fixCycleResult.remaining.length > 0) {
        const pageReports = fixCycleResult.remaining.map((r) => ({
          page: r.page,
          before: toFix.find((f) => f.page === r.page)?.analysis || '',
          after: r.analysis,
        }));
        const postFix = await runPostFixCouncil({
          pageReports,
          sessionId,
          config,
          projectRoot,
          emit,
        });
        postFixVerdicts = postFix.findings;
        unresolved = postFix.findings.filter((f) => f.verdict === 'fail');
        const newDeferred = postFix.findings.filter((f) => f.verdict === 'defer');
        toDefer.push(...newDeferred);
        councilLog += '\n\n--- Post-fix Council ---\n\n' + postFix.debateLog;
      }
    }

    const reportResults = {
      fixed: toFix.filter((f) => !unresolved.some((u) => u.page === f.page)),
      deferred: toDefer,
      dismissed,
      unresolved,
      councilLog,
      postFixVerdicts,
    };
    const reportPath = compileReport(reportResults, outputDir);
    emit({ type: 'visual_testing_complete', reportPath, fixed: reportResults.fixed.length, deferred: toDefer.length, dismissed: dismissed.length, unresolved: unresolved.length });

    return { reportPath, skipped: false, ...reportResults };
  } finally {
    if (browser && !browserOverride) {
      try {
        await browser.close();
      } catch {
        // already closed
      }
    }
    if (visionServer) {
      stopVisionServer(visionServer.proc);
    }
  }
}

// Fix the council-approved findings via the coder, then re-screenshot the
// affected pages. Bounded by config.visual_testing.max_fix_cycles.
async function runFixAndRetestCycle({
  findingsToFix,
  config,
  sessionId,
  projectRoot,
  page,
  screenshotDir,
  visionEndpoint,
  checks,
  emit,
  testPageFn,
  analyzeScreenshotFn,
}) {
  const maxCycles = config.visual_testing?.max_fix_cycles ?? 2;
  let currentFindings = findingsToFix;
  const tm = getTokenMonitor();

  for (let cycle = 0; cycle < maxCycles; cycle++) {
    if (currentFindings.length === 0) break;
    emit({ type: 'visual_testing_fix_cycle_start', cycle: cycle + 1, maxCycles, count: currentFindings.length });

    const summary = currentFindings
      .map((f) => `Page "${f.page}":\n${f.analysis || f.description || ''}`)
      .join('\n\n');

    const coder = instantiateAgent('coder', config?.llm || {}, { projectRoot });
    const systemPrompt = coder.buildSystemPrompt({
      context: '<visual_findings>\n' + summary + '\n</visual_findings>',
      task: `Visual testing found UI issues approved by the council. Fix them:\n\n${summary}`,
    });
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Fix the visual issues described in the context.` },
    ];
    const client = getClient(config?.llm || {});
    const summarizer = async (msgs) => mechanicalCompact(msgs);
    const toolSchemas = getToolSchemas(TOOL_NAMES);
    const result = await agenticLoop({
      client,
      agent: coder,
      messages,
      tools: toolSchemas,
      sessionId,
      contextBudget: config?.agents?.context_budget || 32000,
      summarizer,
      executeTool: async ({ name, args }) =>
        executeTool({ name, args, projectRoot, sessionId, config, agent: 'coder' }),
      emit,
    });
    if (result.usage) tm.track(sessionId, 'coder', 'visual-fix', result.usage);

    // Retest only pages with fix findings.
    const pageNames = [...new Set(currentFindings.map((f) => f.page))];
    const retestPages = config.visual_testing.pages.filter((p) => pageNames.includes(p.name));
    const retestResults = [];
    for (const pageConfig of retestPages) {
      const screenshots = await testPageFn(
        page,
        pageConfig,
        config.visual_testing.target?.url,
        screenshotDir,
        config.visual_testing.target?.wait_after_load || 2000,
      );
      for (const ss of screenshots) {
        if (!ss.path) continue;
        if (ss.name.endsWith('-initial') || ss.name.endsWith('-final')) {
          const analysis = await analyzeScreenshotFn(ss.path, pageConfig.name, checks, visionEndpoint);
          retestResults.push(analysis);
        }
      }
    }
    currentFindings = retestResults.filter((r) => r.hasIssues);
    emit({ type: 'visual_testing_fix_cycle_done', cycle: cycle + 1, remaining: currentFindings.length });

    // Mock client in test mode: avoid infinite coder turns inside fix loop.
    if (isTestMode()) {
      try {
        const { getMockClient } = await import('@openforge/agents');
        getMockClient().resetAgentSession(sessionId, 'coder');
      } catch {
        // already reset
      }
    }
  }
  return { remaining: currentFindings };
}
