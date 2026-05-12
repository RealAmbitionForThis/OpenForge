import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';

export function generateDecisionLog(artifacts) {
  const log = [];
  if (artifacts.plan?.plan?.steps) {
    log.push({
      phase: 'plan',
      decision: `${artifacts.plan.plan.steps.length} steps planned`,
      steps: artifacts.plan.plan.steps.map(s => ({ id: s.id, description: s.description })),
    });
  }
  if (artifacts.council?.verdict) {
    log.push({
      phase: 'council',
      decision: artifacts.council.verdict.result,
      unanimous: artifacts.council.verdict.unanimous,
      changes: artifacts.council.verdict.changes || [],
    });
  }
  if (artifacts.execute?.stepResults) {
    for (const step of artifacts.execute.stepResults) {
      log.push({
        phase: 'execute',
        step: step.stepId,
        files: step.filesChanged,
        qaFindings: step.qa?.total || 0,
      });
    }
  }
  return log;
}

export function saveDecisionLog({ projectRoot, sessionId, artifacts }) {
  const log = generateDecisionLog(artifacts);
  if (log.length === 0) return;

  const dir = path.resolve(projectRoot, '.forge', 'sessions', sessionId);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  const filePath = path.join(dir, 'decision-log.json');
  writeFileSync(filePath, JSON.stringify(log, null, 2), 'utf-8');
  return filePath;
}
