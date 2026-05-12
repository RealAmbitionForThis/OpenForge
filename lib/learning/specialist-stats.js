import { readFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';

const STATS_FILE = '.forge/specialist-stats.jsonl';

export function appendSpecialistStats({ projectRoot, stats }) {
  const filePath = path.resolve(projectRoot, STATS_FILE);
  const dir = path.dirname(filePath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  const line = JSON.stringify({ ...stats, timestamp: Date.now() }) + '\n';
  appendFileSync(filePath, line, 'utf-8');
}

export function getSpecialistAccuracy(projectRoot) {
  const filePath = path.resolve(projectRoot, STATS_FILE);
  if (!existsSync(filePath)) return {};

  const lines = readFileSync(filePath, 'utf-8').trim().split('\n').filter(Boolean);
  const perAgent = {};

  for (const line of lines) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }

    for (const agent of entry.seated || []) {
      if (!perAgent[agent]) perAgent[agent] = { seated: 0, approvedWhenSeated: 0, rejectedWhenSeated: 0 };
      perAgent[agent].seated++;
      if (entry.verdict === 'approved' || entry.verdict === 'approved_with_changes') {
        perAgent[agent].approvedWhenSeated++;
      } else if (entry.verdict === 'rejected') {
        perAgent[agent].rejectedWhenSeated++;
      }
    }
  }

  return perAgent;
}
