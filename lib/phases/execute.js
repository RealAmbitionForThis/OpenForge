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
import { sliceForStep, updateAfterStep, serializeState } from '../session-state.js';

function resolveCodingMode(ctx) {
  if (ctx.codingModeOverride) return ctx.codingModeOverride;
  if (ctx.codingMode) return ctx.codingMode;
  if (ctx.prior?.plan?.codingMode) return ctx.prior.plan.codingMode;
  return ctx.config?.coding?.mode || 'careful';
}

export async function executePhase(ctx, emit = () => {}) {
  const { config, sessionId, projectRoot, prior, abortSignal, autoMode } = ctx;
  const plan = prior?.plan?.plan || ctx.plan || { steps: [] };
  const steps = plan.steps || [];

  if (steps.length === 0) {
    return { stepsExecuted: 0, filesChanged: [] };
  }

  const emptyFileSteps = steps.filter(s => !s.files || s.files.length === 0);
  if (emptyFileSteps.length > 0) {
    emit({ type: 'warning', subtype: 'empty_step_files',
      message: `${emptyFileSteps.length} plan step(s) have no target files.` });
  }

  let sessionState = prior?.execute?.sessionState
    || prior?.understand?.sessionState
    || null;

  const codingMode = resolveCodingMode(ctx);
  const codingModeRules = getModeRules(codingMode);

  const branchResult = ensureSessionBranch({ projectRoot, sessionId, config });
  if (branchResult.ok && branchResult.created) {
    emit({ type: 'warning', subtype: 'session_branch', branch: branchResult.branch, message: `Created session branch ${branchResult.branch}` });
  }

  const filesChanged = new Set();
  const stepResults = [];
  const qaResults = [];
  const client = getClient(config);
  const toolSchemas = getToolSchemas(TOOL_NAMES);
  const summarizer = async (messages) => mechanicalCompact(messages);
  const tm = getTokenMonitor();

  for (const step of steps) {
    if (abortSignal?.aborted) throwAborted();
    emit({ type: 'phase', name: `execute:step:${step.id}`, status: 'in_progress' });

    const stepFilesChanged = new Set();
    const stepRun = await runCoderStep({
      step, client, toolSchemas, summarizer, sessionId, projectRoot, config, abortSignal, emit,
      codingModeRules, sessionState,
      collectFile: (path) => { filesChanged.add(path); stepFilesChanged.add(path); },
    });
    if (stepRun.usage) tm.track(sessionId, 'coder', 'execute', stepRun.usage);
    emit({ type: 'agent_complete', name: 'coder', sessionId, step: step.id, tokensUsed: stepRun.usage });

    if (sessionState && stepFilesChanged.size > 0) {
      try {
        const updates = await extractFileStructure({
          files: [...stepFilesChanged], projectRoot, client, config,
        });
        updateAfterStep(sessionState, {
          stepId: step.id,
          filesChanged: [...stepFilesChanged],
          updates,
        });
      } catch (err) {
        emit({ type: 'warning', subtype: 'session_state_update_failed', message: err.message });
      }
    }

    let qa = null;
    if (autoMode && stepFilesChanged.size > 0) {
      qa = await runQaStep({
        step, changedFiles: [...stepFilesChanged], sessionId, projectRoot, config, emit, sessionState,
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

    if (qa?.critical > 0 && config?.execute?.replan_on_failure) {
      const stepIdx = steps.indexOf(step);
      const remaining = steps.slice(stepIdx + 1);
      if (remaining.length > 0) {
        emit({ type: 'warning', subtype: 'replanning', message: `Step ${step.id} has ${qa.critical} critical QA issue(s). Re-planning remaining ${remaining.length} step(s).` });
        const replanned = await replanRemainingSteps({
          completedSteps: steps.slice(0, stepIdx + 1),
          failedStep: step,
          qaFindings: qa.findings,
          remainingSteps: remaining,
          sessionState,
          client, config, sessionId, projectRoot, emit,
        });
        if (replanned.length > 0) {
          steps.splice(stepIdx + 1, remaining.length, ...replanned);
          emit({ type: 'warning', subtype: 'replan_complete', message: `Re-planned: ${replanned.length} step(s) replacing ${remaining.length}.` });
        }
      }
    }
  }

  const postHookResult = await runPostExecuteHooks({
    sessionId, projectRoot, config, emit,
  });

  const verification = await runVerificationWithRetry({
    config, client, toolSchemas, summarizer, sessionId, projectRoot, abortSignal, emit,
    collectFile: (p) => filesChanged.add(p),
  });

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
    sessionState: sessionState ? serializeState(sessionState) : null,
  };
}

async function runCoderStep({ step, client, toolSchemas, summarizer, sessionId, projectRoot, config, abortSignal, emit, collectFile, codingModeRules = '', sessionState = null }) {
  if (isTestMode()) {
    try { getMockClient().resetAgentSession(sessionId, 'coder'); } catch {}
  }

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
  let stateBlock = '';
  if (sessionState) {
    const slice = sliceForStep(sessionState, step.files || []);
    if (slice && Object.keys(slice.files || {}).length > 0) {
      stateBlock = `\n\n<project_state>\n${JSON.stringify(slice, null, 2)}\n</project_state>`;
    }
  }
  const fullContext = learned.content
    ? `${learned.content}\n\n${stepContext}${stateBlock}`
    : `${stepContext}${stateBlock}`;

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

async function runQaStep({ step, changedFiles, sessionId, projectRoot, config, emit, sessionState = null }) {
  emit({ type: 'agent_start', name: 'critic', sessionId, step: step.id, role: 'qa' });
  const critic = instantiateAgent('critic', config?.llm || {}, { projectRoot });
  const fileContents = {};
  for (const p of changedFiles) {
    try { fileContents[p] = readFile({ path: p, projectRoot }); }
    catch (err) { fileContents[p] = `<failed to read: ${err.message}>`; }
  }
  const stateSlice = sessionState ? sliceForStep(sessionState, changedFiles) : null;
  const result = await critic.run({
    context: JSON.stringify({
      step, changedFiles, fileContents,
      ...(stateSlice && Object.keys(stateSlice.files || {}).length > 0 ? { relatedFiles: stateSlice } : {}),
    }, null, 2).slice(0, 16000),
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

async function extractFileStructure({ files, projectRoot, client, config }) {
  const fileContents = {};
  for (const f of files) {
    try {
      const raw = readFileSync(path.resolve(projectRoot, f), 'utf-8');
      const lines = raw.split('\n');
      if (lines.length > 500) {
        const head = lines.slice(0, 200).join('\n');
        const tail = lines.slice(-100).join('\n');
        fileContents[f] = `${head}\n\n... [lines 201-${lines.length - 100} omitted] ...\n\n${tail}`;
      } else {
        fileContents[f] = raw;
      }
    } catch {
      fileContents[f] = '';
    }
  }

  const prompt = `Extract the structural map from these files. For each file output: exports (name, line), imports (from, names), functions (name, line, endLine), classes (name, line), constants (name, line), totalLines.

Output ONLY valid JSON: { "files": [ { "path": "...", "exports": [...], "imports": [...], "functions": [...], "classes": [...], "constants": [...], "totalLines": number } ] }

Files:
${Object.entries(fileContents).map(([p, c]) => `--- ${p} ---\n${c}`).join('\n\n')}`;

  try {
    const response = await client.chat(
      [{ role: 'user', content: prompt }],
      { max_tokens: 8192, temperature: 0.1 },
    );
    const text = response.content || '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return [];
    const parsed = JSON.parse(jsonMatch[0]);
    return Array.isArray(parsed.files) ? parsed.files : [];
  } catch {
    return [];
  }
}

async function replanRemainingSteps({ completedSteps, failedStep, qaFindings, remainingSteps, sessionState, client, config, sessionId, projectRoot, emit }) {
  const criticalFindings = qaFindings.filter(f => f.severity === 'critical');
  const prompt = `You are a planner. A multi-step implementation plan partially succeeded but step ${failedStep.id} ("${failedStep.description}") produced critical QA issues.

Completed steps: ${completedSteps.map(s => `${s.id}: ${s.description}`).join('\n')}

Failed step QA issues:
${criticalFindings.map(f => `- ${f.description || f.message || JSON.stringify(f)}`).join('\n')}

Original remaining steps:
${remainingSteps.map(s => `${s.id}: ${s.description} (files: ${(s.files || []).join(', ')})`).join('\n')}

Re-plan the remaining steps accounting for the QA issues. Output ONLY valid JSON: { "steps": [{ "id": "string", "description": "string", "action": "create|edit|refactor", "files": ["string"], "dependencies": ["string"] }] }`;

  try {
    const response = await client.chat(
      [{ role: 'user', content: prompt }],
      { max_tokens: 4096, temperature: 0.2 },
    );
    const text = response.content || '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return remainingSteps;
    const parsed = JSON.parse(jsonMatch[0]);
    return Array.isArray(parsed.steps) ? parsed.steps : remainingSteps;
  } catch {
    emit({ type: 'warning', subtype: 'replan_failed', message: 'Re-planning failed, continuing with original steps.' });
    return remainingSteps;
  }
}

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
