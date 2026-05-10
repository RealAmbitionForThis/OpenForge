import { agenticLoop, getClient, getTokenMonitor, getMockClient, isTestMode, mechanicalCompact } from '@openforge/agents';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { instantiateAgent } from '../agents/registry.js';
import { executeTool, getToolSchemas, TOOL_NAMES } from '../tools/registry.js';
import { readFile } from '../tools/read-file.js';
import { ensureSessionBranch, getRecentForgeDiff, isGitRepo } from '../tools/git-auto.js';
import { runVisualTesting } from '../visual/run.js';
import { buildLearnedRulesContext, SOFT_CONTEXT_TOKEN_CAP } from '../learning/inject.js';
import { getModeRules } from '../modes/index.js';

// Priority: explicit ctx override (sidebar/slash) > planner-picked > config default.
function resolveCodingMode(ctx) {
  if (ctx.codingModeOverride) return ctx.codingModeOverride;
  if (ctx.codingMode) return ctx.codingMode;
  if (ctx.prior?.plan?.codingMode) return ctx.prior.plan.codingMode;
  return ctx.config?.coding?.mode || 'careful';
}

// Coder needs web_search + web_fetch so it can verify library APIs and current
// best practices before writing code. The earlier no-network filter has been
// removed — agents that should not browse can be locked down at the template
// level by omitting the tools from their <available_tools> block.
const ALL_TOOLS = (_n) => true;

export async function executePhase(ctx, emit = () => {}) {
  const { config, sessionId, projectRoot, prior, abortSignal, autoMode } = ctx;
  const plan = prior?.plan?.plan || ctx.plan || { steps: [] };
  const steps = plan.steps || [];

  if (steps.length === 0) {
    return { stepsExecuted: 0, filesChanged: [] };
  }

  const codingMode = resolveCodingMode(ctx);
  const codingModeRules = getModeRules(codingMode);

  // Optional per-session branch. Silent no-op when no .git or feature disabled.
  const branchResult = ensureSessionBranch({ projectRoot, sessionId, config });
  if (branchResult.ok && branchResult.created) {
    emit({ type: 'warning', subtype: 'session_branch', branch: branchResult.branch, message: `Created session branch ${branchResult.branch}` });
  }

  const filesChanged = new Set();
  const stepResults = [];
  const qaResults = [];
  const client = getClient(config?.llm || {});
  const toolSchemas = getToolSchemas(TOOL_NAMES.filter(ALL_TOOLS));
  const summarizer = async (messages) => mechanicalCompact(messages);
  const tm = getTokenMonitor();

  for (const step of steps) {
    if (abortSignal?.aborted) throwAborted();
    emit({ type: 'phase', name: `execute:step:${step.id}`, status: 'in_progress' });

    const stepFilesChanged = new Set();
    const stepRun = await runCoderStep({
      step, client, toolSchemas, summarizer, sessionId, projectRoot, config, abortSignal, emit,
      codingModeRules,
      collectFile: (path) => { filesChanged.add(path); stepFilesChanged.add(path); },
    });
    if (stepRun.usage) tm.track(sessionId, 'coder', 'execute', stepRun.usage);
    emit({ type: 'agent_complete', name: 'coder', sessionId, step: step.id, tokensUsed: stepRun.usage });

    let qa = null;
    if (autoMode && stepFilesChanged.size > 0) {
      qa = await runQaStep({
        step, changedFiles: [...stepFilesChanged], sessionId, projectRoot, config, emit,
      });
      if (qa?.usage) tm.track(sessionId, 'critic', 'execute-qa', qa.usage);
      qaResults.push({ stepId: step.id, ...qa });
    }

    stepResults.push({
      stepId: step.id,
      content: stepRun.content,
      iterations: stepRun.iterations,
      loop: stepRun.loop || null,
      filesChanged: [...stepFilesChanged],
      qa: qa ? { critical: qa.critical, important: qa.important, total: qa.findingsCount } : null,
    });
    emit({ type: 'phase', name: `execute:step:${step.id}`, status: 'complete' });
  }

  // Post-execute hooks: safety-diff + diff-reviewer over the git diff of the
  // forge: commits this run produced. Then fresh build/test verification.
  const postHookResult = await runPostExecuteHooks({
    sessionId, projectRoot, config, emit,
  });

  const verification = await runVerificationWithRetry({
    config, client, toolSchemas, summarizer, sessionId, projectRoot, abortSignal, emit,
    collectFile: (p) => filesChanged.add(p),
  });

  // Visual testing: gated by config.visual_testing.enabled. Council 1 inside
  // runVisualTesting decides whether to actually run the screenshots.
  let visual = null;
  if (config?.visual_testing?.enabled) {
    try {
      visual = await runVisualTesting({
        config,
        projectRoot,
        sessionId,
        filesChanged: [...filesChanged],
        taskSummary: plan?.summary || '',
        emit,
      });
    } catch (err) {
      emit({ type: 'warning', subtype: 'visual_testing_failed', message: err.message });
      visual = { skipped: true, reason: 'visual testing crashed: ' + err.message };
    }
  }

  return {
    stepsExecuted: stepResults.length,
    filesChanged: [...filesChanged],
    stepResults,
    qaResults,
    branch: branchResult.ok ? branchResult.branch : null,
    safety: postHookResult.safety,
    diffReview: postHookResult.diffReview,
    verification,
    visual,
  };
}

async function runCoderStep({ step, client, toolSchemas, summarizer, sessionId, projectRoot, config, abortSignal, emit, collectFile, codingModeRules = '' }) {
  if (isTestMode()) {
    try { getMockClient().resetAgentSession(sessionId, 'coder'); } catch {}
  }

  // Auto-injected context: learned rules from .forge/context.md. SOFT cap of
  // SOFT_CONTEXT_TOKEN_CAP (500) — we never drop rules, but emit a warning
  // when over so the UI can nudge the user to run cleanup. The coder always
  // gets the full list; honest signal beats silent truncation.
  const learned = buildLearnedRulesContext(projectRoot);
  if (learned.overflow) {
    emit({
      type: 'learning_context_overflow',
      ruleCount: learned.ruleCount,
      tokens: learned.tokens,
      softCap: SOFT_CONTEXT_TOKEN_CAP,
      message: `Learned-rules context is ${learned.tokens} tokens (over ${SOFT_CONTEXT_TOKEN_CAP}-token soft cap, ${learned.ruleCount} rules). Consider running rule cleanup.`,
    });
  }

  const stepContext = JSON.stringify({ step, files: step.files });
  const fullContext = learned.content
    ? `${learned.content}\n\n${stepContext}`
    : stepContext;

  const coder = instantiateAgent('coder', config?.llm || {}, { projectRoot });
  const systemPrompt = coder.buildSystemPrompt({
    context: fullContext,
    task: step.description,
    coding_mode_rules: codingModeRules,
    step_action_rules: buildStepActionRules(step),
  });

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `Implement this step: ${step.description}\n\nTarget files: ${(step.files || []).join(', ')}` },
  ];

  emit({ type: 'agent_start', name: 'coder', sessionId, step: step.id });

  return await agenticLoop({
    client,
    agent: coder,
    messages,
    tools: toolSchemas,
    sessionId,
    abortSignal,
    contextBudget: config?.agents?.context_budget || 32000,
    summarizer,
    executeTool: async ({ name, args }) => {
      const exec = await executeTool({ name, args, projectRoot, sessionId, config, agent: 'coder' });
      if (exec.ok && exec.result?.path) collectFile(exec.result.path);
      return exec;
    },
    emit,
  });
}

async function runCoderRetryStep({ verification, client, toolSchemas, summarizer, sessionId, projectRoot, config, abortSignal, emit, collectFile }) {
  if (isTestMode()) {
    try { getMockClient().resetAgentSession(sessionId, 'coder'); } catch {}
  }
  const coder = instantiateAgent('coder', config?.llm || {}, { projectRoot });
  const systemPrompt = coder.buildSystemPrompt({
    context: `<verification_failure>\nstage: ${verification.stage}\nerror:\n${(verification.error || '').slice(0, 4000)}\n</verification_failure>`,
    task: 'Fix the verification failure above.',
  });
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `The build/test failed after your last set of edits. Stage: ${verification.stage}. Read the error, find the offending code, and fix it. You have one attempt.` },
  ];
  emit({ type: 'agent_start', name: 'coder', sessionId, role: 'verify-fix' });
  const result = await agenticLoop({
    client, agent: coder, messages, tools: toolSchemas, sessionId, abortSignal,
    contextBudget: config?.agents?.context_budget || 32000,
    summarizer,
    executeTool: async ({ name, args }) => {
      const exec = await executeTool({ name, args, projectRoot, sessionId, config, agent: 'coder' });
      if (exec.ok && exec.result?.path) collectFile(exec.result.path);
      return exec;
    },
    emit,
  });
  emit({ type: 'agent_complete', name: 'coder', sessionId, role: 'verify-fix', tokensUsed: result.usage });
}

async function runQaStep({ step, changedFiles, sessionId, projectRoot, config, emit }) {
  emit({ type: 'agent_start', name: 'critic', sessionId, step: step.id, role: 'qa' });
  const critic = instantiateAgent('critic', config?.llm || {}, { projectRoot });
  const fileContents = {};
  for (const p of changedFiles) {
    try { fileContents[p] = readFile({ path: p, projectRoot }); }
    catch (err) { fileContents[p] = `<failed to read: ${err.message}>`; }
  }
  const result = await critic.run({
    context: JSON.stringify({ step, changedFiles, fileContents }, null, 2).slice(0, 16000),
    task: `Auto-mode QA: review the implementation of step ${step.id}. Find regressions, missed edge cases, hallucinated APIs, broken contracts.`,
    sessionId,
    stream: true,
    onToken: (token) => {
      emit({ type: 'token', content: token, source: 'content' });
    },
  });
  const findings = result?.parsed?.findings || [];
  const critical = findings.filter((f) => f.severity === 'critical').length;
  const important = findings.filter((f) => f.severity === 'important').length;
  emit({ type: 'agent_complete', name: 'critic', sessionId, step: step.id, role: 'qa', tokensUsed: result.usage });
  if (critical > 0) {
    emit({ type: 'warning', subtype: 'qa_critical', step: step.id, count: critical, message: `Auto-QA found ${critical} critical issue(s) in step ${step.id}` });
  }
  return { findings, findingsCount: findings.length, critical, important, usage: result.usage };
}

async function runVerificationWithRetry({ config, client, toolSchemas, summarizer, sessionId, projectRoot, abortSignal, emit, collectFile }) {
  if (!(config?.execute?.verify_after_execute !== false)) return null;
  let verification = await runFreshVerification({ projectRoot, config, abortSignal, emit });
  if (!verification.passed && verification.canRetry) {
    emit({ type: 'warning', subtype: 'verify_failed_retrying', stage: verification.stage, message: 'Fresh verification failed — giving coder one more turn.' });
    await runCoderRetryStep({
      verification, client, toolSchemas, summarizer, sessionId, projectRoot, config, abortSignal, emit, collectFile,
    });
    verification = await runFreshVerification({ projectRoot, config, abortSignal, emit, secondAttempt: true });
  }
  if (!verification.passed) {
    emit({ type: 'warning', subtype: 'verify_failed_paused', stage: verification.stage, message: `Build/test still failing after retry. ${verification.error?.slice(0, 200) || ''}` });
  }
  return verification;
}

// Run safety-diff + diff-reviewer over the cumulative forge: commit diff. No-op
// when not a git repo (no diff source).
async function runPostExecuteHooks({ sessionId, projectRoot, config, emit }) {
  const out = { safety: null, diffReview: null };
  const hooks = config?.execute?.post_hooks || ['safety-diff', 'diff-reviewer'];
  if (hooks.length === 0) return out;
  if (!isGitRepo(projectRoot)) return out;
  const diffResult = getRecentForgeDiff({ projectRoot });
  if (!diffResult.ok || !diffResult.diff) return out;

  const diffContext = `<diff>\n${diffResult.diff.slice(0, 32000)}\n</diff>`;
  const tm = getTokenMonitor();

  if (hooks.includes('safety-diff')) {
    try {
      emit({ type: 'agent_start', name: 'safety-diff', sessionId, role: 'post-execute' });
      const agent = instantiateAgent('safety-diff', config?.llm || {}, { projectRoot });
      const r = await agent.run({ context: diffContext, task: 'Scan the diff for removed safety checks. Flag SAFETY_REMOVAL findings.', sessionId, stream: true, onToken: (tok) => emit({ type: 'token', content: tok, source: 'content' }) });
      if (r.usage) tm.track(sessionId, 'safety-diff', 'post-execute', r.usage);
      const findings = r?.parsed?.findings || [];
      const critical = findings.filter((f) => f.severity === 'critical').length;
      out.safety = { findings, critical, usage: r.usage };
      emit({ type: 'agent_complete', name: 'safety-diff', sessionId, role: 'post-execute', tokensUsed: r.usage });
      if (critical > 0) {
        emit({ type: 'warning', subtype: 'safety_removal', count: critical, message: `safety-diff flagged ${critical} SAFETY_REMOVAL finding(s) — review before proceeding.` });
      }
    } catch (err) {
      emit({ type: 'warning', subtype: 'post_hook_failed', hook: 'safety-diff', message: err.message });
    }
  }

  if (hooks.includes('diff-reviewer')) {
    try {
      emit({ type: 'agent_start', name: 'diff-reviewer', sessionId, role: 'post-execute' });
      const agent = instantiateAgent('diff-reviewer', config?.llm || {}, { projectRoot });
      const r = await agent.run({ context: diffContext, task: 'Compare before/after of changed functions. Flag dropped edge cases, signature drift, dead-on-arrival, broken callers.', sessionId, stream: true, onToken: (tok) => emit({ type: 'token', content: tok, source: 'content' }) });
      if (r.usage) tm.track(sessionId, 'diff-reviewer', 'post-execute', r.usage);
      const findings = r?.parsed?.findings || [];
      out.diffReview = { findings, usage: r.usage };
      emit({ type: 'agent_complete', name: 'diff-reviewer', sessionId, role: 'post-execute', tokensUsed: r.usage });
    } catch (err) {
      emit({ type: 'warning', subtype: 'post_hook_failed', hook: 'diff-reviewer', message: err.message });
    }
  }

  return out;
}

// Run build + test in a clean subprocess. State accumulated in the agent
// conversation can't help here — fresh process, fresh imports.
async function runFreshVerification({ projectRoot, config, abortSignal, emit, secondAttempt = false }) {
  emit({ type: 'phase', name: 'verify', status: 'in_progress', secondAttempt });
  const pkgPath = path.join(projectRoot, 'package.json');
  if (!existsSync(pkgPath)) {
    emit({ type: 'phase', name: 'verify', status: 'complete', skipped: 'no-package-json' });
    return { passed: true, skipped: 'no-package-json' };
  }
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
  const scripts = pkg.scripts || {};

  if (scripts.build) {
    const result = await runScript('npm run build', projectRoot, abortSignal);
    if (result.exitCode !== 0) {
      emit({ type: 'phase', name: 'verify', status: 'failed', stage: 'build' });
      return { passed: false, stage: 'build', error: result.stderr || result.stdout, canRetry: !secondAttempt };
    }
  }
  if (scripts.test) {
    const result = await runScript('npm test', projectRoot, abortSignal);
    if (result.exitCode !== 0) {
      emit({ type: 'phase', name: 'verify', status: 'failed', stage: 'test' });
      return { passed: false, stage: 'test', error: result.stderr || result.stdout, canRetry: !secondAttempt };
    }
  }
  emit({ type: 'phase', name: 'verify', status: 'complete' });
  return { passed: true };
}

function runScript(command, cwd, abortSignal) {
  return new Promise((resolve) => {
    const isWin = process.platform === 'win32';
    const shell = isWin ? 'powershell.exe' : '/bin/bash';
    const flag = isWin ? '-Command' : '-c';
    const child = spawn(shell, [flag, command], {
      cwd,
      env: { ...process.env, OPENFORGE_TEST_MODE: process.env.OPENFORGE_TEST_MODE || '' },
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    if (abortSignal) {
      abortSignal.addEventListener('abort', () => child.kill('SIGKILL'), { once: true });
    }
    child.on('close', (code) => resolve({ exitCode: code ?? 1, stdout, stderr }));
    child.on('error', (err) => resolve({ exitCode: 1, stdout, stderr: err.message }));
  });
}

function throwAborted() {
  const e = new Error('execute phase aborted');
  e.code = 'ABORTED';
  throw e;
}

// "create" steps target files that don't exist yet — reading or grepping them
// is wasted tool calls and a known failure mode (the coder reads, sees nothing,
// then writes anyway). Emit an explicit override that wins over the generic
// "ALWAYS read before edit" rule.
export function buildStepActionRules(step) {
  if (step?.action !== 'create') return '';
  const files = (step.files || []).join(', ');
  return [
    '<step_action>',
    `This step CREATES new files${files ? `: ${files}` : ''}.`,
    'Do NOT call read_file or grep on these files — they do not exist yet.',
    'Skip the read-before-edit rule for them and write directly with write_file.',
    '</step_action>',
  ].join('\n');
}
