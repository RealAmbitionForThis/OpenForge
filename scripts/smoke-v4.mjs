import { chromium } from 'playwright';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), '.forge', 'smoke-v4');
mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:3100';

async function shot(page, name) {
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false });
  console.log(`✓ ${name}`);
}

// Wipe sessions if any.
try { rmSync(join(process.cwd(), '.forge', 'sessions'), { recursive: true, force: true }); } catch {}

// Create a session.
const created = await fetch(`${URL}/api/sessions`, { method: 'POST' }).then((r) => r.json());
console.log('session:', created.id);

// Drive the build pipeline directly via /api/chat. Read the SSE stream to
// completion before opening the browser — UI then loads the persisted
// session and renders everything that's been saved.
const res = await fetch(`${URL}/api/chat`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    message: 'build a hello function',
    sessionId: created.id,
    mode: 'build',
  }),
});
const reader = res.body.getReader();
const decoder = new TextDecoder();
let buf = '';
let modeEvent = null;
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  buf += decoder.decode(value, { stream: true });
  const lines = buf.split('\n');
  buf = lines.pop();
  for (const line of lines) {
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim();
    if (data === '[DONE]') break;
    try {
      const e = JSON.parse(data);
      if (e.type === 'mode_selected') modeEvent = e;
      if (e.type === 'phase') console.log('  phase:', e.name, e.status);
      if (e.type === 'agent_start') console.log('  agent:', e.name);
    } catch {}
  }
}
console.log('mode_selected:', modeEvent);

// Now load the UI which reads the persisted session.
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
});
const page = await ctx.newPage();

await page.goto(`${URL}/chat`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await shot(page, '01-build-loaded');

// Click Report tab (in artifact panel — first occurrence in DOM, not sidebar)
await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Report');
  if (buttons.length > 0) buttons[0].click();
});
await page.waitForTimeout(500);
await shot(page, '02-report-tab');

await page.evaluate(() => {
  // Plan tab in the artifact panel — find the second Plan button (sidebar has one too)
  const buttons = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Plan');
  if (buttons.length > 1) buttons[1].click();
  else if (buttons.length === 1) buttons[0].click();
});
await page.waitForTimeout(500);
await shot(page, '03-plan-tab');

// Council mode run — show debate live
const session2 = await fetch(`${URL}/api/sessions`, { method: 'POST' }).then((r) => r.json());
const res2 = await fetch(`${URL}/api/chat`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    message: 'audit security of /api/payments endpoint',
    sessionId: session2.id,
    mode: 'council',
  }),
});
// Don't await full pipeline — capture mid-stream from the browser.
res2.body.getReader().read(); // start it

await page.goto(`${URL}/chat`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(800);
// Click Council tab
await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Council');
  if (buttons.length > 1) buttons[1].click();
  else if (buttons.length === 1) buttons[0].click();
});
for (let i = 0; i < 8; i++) {
  await page.waitForTimeout(800);
  await shot(page, `04-council-${String(i).padStart(2,'0')}`);
}

await browser.close();
console.log('done →', OUT);
