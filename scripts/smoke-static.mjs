import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), '.forge', 'smoke-static');
mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:3100';

async function shot(page, name) {
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false });
  console.log(`✓ ${name}`);
}

async function clickArtifactTab(page, label) {
  await page.evaluate((lbl) => {
    const matches = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === lbl);
    if (matches.length >= 2) matches[matches.length - 1].click();
    else if (matches.length === 1) matches[0].click();
  }, label);
}

// Write a session file directly to disk with realistic mock content showing
// the new features. We use the persistence path the server reads on /chat
// load. No /api/chat round-trip = no webpack chunk corruption.
const sessionId = '20260504-demo';
const sessionDir = join(process.cwd(), '.forge', 'sessions');
mkdirSync(sessionDir, { recursive: true });

const reportContent = `# OpenForge session ${sessionId}

Generated: 2026-05-04T20:30:00.000Z

## Understand
- Language: javascript
- Framework: Next.js
- Subsystems: api, components, lib, packages

## Plan
### Step 1: Create Order model with status lifecycle
Files: models/Order.js

### Step 2: Add order CRUD routes
Files: routes/orders.js

### Step 3: Write order lifecycle tests
Files: tests/orders.test.js

## Execute
- Steps executed: 3
- Files changed: models/Order.js

## Review
- Health score: 87

### [important] Missing input validation on order endpoints
Location: \`routes/orders.js:42\`
The POST handler accepts user-supplied IDs without sanitization.
**Fix:** Add zod validation schema before persisting.
`;

const session = {
  id: sessionId,
  title: 'Hello function build',
  mode: 'build',
  codingMode: 'careful',
  createdAt: '2026-05-04T20:30:00.000Z',
  updatedAt: '2026-05-04T20:30:30.000Z',
  messages: [
    { role: 'user', content: 'build a hello function', id: 'm1' },
    {
      role: 'assistant',
      id: 'm2',
      content: `Created **Order** model at \`models/Order.js\` with status lifecycle. Added CRUD routes at \`routes/orders.js\`. Wrote 3 unit tests.

**Plan (3 steps)**
1. Create Order model with status lifecycle (\`models/Order.js\`)
2. Add order CRUD routes (\`routes/orders.js\`)
3. Write order lifecycle tests (\`tests/orders.test.js\`)

**Executed:** 3 step(s); 1 file(s) changed. Files: \`models/Order.js\`

_Full report visible in the **Report** panel on the right._`,
      thinking: 'Decomposing the goal into orderable steps with explicit dependencies...',
      toolCalls: [],
    },
  ],
};

writeFileSync(join(sessionDir, `${sessionId}.json`), JSON.stringify(session, null, 2));

// Also write a mock report file to .forge/output for the path display.
const outputDir = join(process.cwd(), '.forge', 'output');
mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, `${sessionId}.md`), reportContent);

// Browser
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
});
const page = await ctx.newPage();

// /chat page auto-loads the first session from /api/sessions list — that's
// the session file we just wrote.
await page.goto(`${URL}/chat`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
await shot(page, '01-build-with-markdown');

// Now seed the store with the report content via SSE handler simulation
await page.evaluate((rc) => {
  // Reach into the store via the module — Zustand exposes it through hooks.
  // Easier hack: dispatch our SSE handler from the imported module via window.
  // Since we don't have a global handle, we'll just simulate via the store's
  // public setter. Look for the React DevTools hook.
  // Actually, let's call the store setter directly through window.__store if exposed.
  if (window.__OPENFORGE_STORE__?.setState) {
    window.__OPENFORGE_STORE__.setState({
      lastReportContent: rc,
      lastReportPath: 'C:/.../report.md',
      artifactTab: 'report',
      plan: { steps: [
        { id: 1, description: 'Create Order model with status lifecycle', files: ['models/Order.js'] },
        { id: 2, description: 'Add order CRUD routes', files: ['routes/orders.js'] },
        { id: 3, description: 'Write order lifecycle tests', files: ['tests/orders.test.js'] },
      ]},
      planSteps: [
        { id: 1, description: 'Create Order model with status lifecycle', files: ['models/Order.js'] },
        { id: 2, description: 'Add order CRUD routes', files: ['routes/orders.js'] },
        { id: 3, description: 'Write order lifecycle tests', files: ['tests/orders.test.js'] },
      ],
      autoSelectedMode: 'careful',
      autoSelectedModeReason: 'Selected careful mode: standard feature addition with no security-sensitive paths.',
      councilMembers: ['advocate', 'attacker', 'security', 'edge-case'],
      councilStatements: {
        advocate: 'The plan is sound. Three discrete steps, clear file paths, separation of model/route/test concerns. **Proceed**.',
        attacker: 'Risks: 1) Step 2 lacks input validation — POST handlers should sanitize. 2) No transaction wrapper for status updates. 3) The status lifecycle states need to be enumerated explicitly.',
        security: 'Auth check missing on routes/orders.js. Add session middleware before allowing CRUD operations.',
        'edge-case': 'What about concurrent updates to the same order? Need optimistic locking or `updated_at` check.',
      },
      councilTranscript: [
        { round: 1, agent: 'advocate', position: 'for', content: 'The plan is sound. Three discrete steps, clear file paths, separation of model/route/test concerns. **Proceed**.' },
        { round: 1, agent: 'attacker', position: 'against', content: 'Risks I see:\n- **[important]** Step 2 lacks input validation — POST handlers should sanitize. (`routes/orders.js`)\n- **[important]** No transaction wrapper for status updates. (`models/Order.js`)\n- **[minor]** Status lifecycle states need to be enumerated explicitly.' },
        { round: 1, agent: 'security', position: 'against', content: '**[critical]** Auth check missing on `routes/orders.js`. Add session middleware before allowing CRUD operations.\n  - Fix: gate the router with `requireAuth()` middleware before any handler.' },
        { round: 1, agent: 'edge-case', position: 'against', content: 'Concurrent-update edge case: two requests update the same order simultaneously and one wins silently.\n- Fix: optimistic locking via `updated_at` check or version column.' },
        { round: 2, agent: 'advocate', position: 'for', content: 'Conceding the auth + transaction points — those are real. Status enumeration nit is fine to defer to a constants file. Updated proposal: ship steps 1-3 with the three required changes.' },
        { round: 2, agent: 'attacker', position: 'genuine_tradeoff', content: 'Down to one open question: do we add zod or use the existing `validate.js`? Both work. **Genuine tradeoff** — kicking to user.' },
        { round: 2, agent: 'security', position: 'for', content: 'Satisfied if auth middleware is added before merge. Ready to approve with that change.' },
        { round: 2, agent: 'edge-case', position: 'for', content: 'Locking via `updated_at` is sufficient for V1. Approve with required change.' },
      ],
      councilSummaries: {
        1: 'Advocate proposes plan as-is. Attacker raises 3 risks (validation, transactions, lifecycle). Security flags missing auth (critical). Edge-case flags concurrency. Remaining dispute: whether validation belongs in zod vs existing validate.js — split between attacker and advocate.',
      },
      councilVotes: [
        { agent: 'advocate', vote: 'approve' },
        { agent: 'attacker', vote: 'approve_with_changes' },
        { agent: 'security', vote: 'approve_with_changes' },
        { agent: 'edge-case', vote: 'approve_with_changes' },
      ],
      councilVerdict: { result: 'approved_with_changes', changes: ['Add zod validation', 'Wrap status updates in a transaction', 'Add auth middleware'] },
      councilConvergence: { converged: true, reason: 'unanimous', agreedCount: 4, totalAgents: 4, dissenters: [], remainingDispute: '' },
    });
  }
}, reportContent);

await clickArtifactTab(page, 'Report');
await page.waitForTimeout(600);
await shot(page, '02-report-tab');

await clickArtifactTab(page, 'Plan');
await page.waitForTimeout(600);
await shot(page, '03-plan-tab');

await clickArtifactTab(page, 'Council');
await page.waitForTimeout(600);
await shot(page, '04-council-tab');

await browser.close();
console.log('done →', OUT);
