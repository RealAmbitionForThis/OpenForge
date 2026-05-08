import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), '.forge', 'smoke-final');
mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:3100';

async function shot(page, name) {
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false });
  console.log(`✓ ${name}`);
}

async function clickArtifactTab(page, label) {
  await page.evaluate((lbl) => {
    const matches = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === lbl);
    // Artifact tabs are the LAST occurrences in DOM (right side); sidebar tabs render first.
    if (matches.length >= 2) matches[matches.length - 1].click();
    else if (matches.length === 1) matches[0].click();
  }, label);
}

async function streamChat(sessionId, message, mode) {
  const res = await fetch(`${URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sessionId, mode }),
  });
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      if (line.startsWith('data:') && line.includes('[DONE]')) return;
    }
  }
}

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
});
const page = await ctx.newPage();

// Warm /chat compile FIRST so chunks are stable before we fire heavy backend routes.
await page.goto(`${URL}/chat`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2000);

// Now drive a build pipeline via fetch (this compiles /api/chat).
const s1 = await fetch(`${URL}/api/sessions`, { method: 'POST' }).then((r) => r.json());
console.log('build session:', s1.id);
await streamChat(s1.id, 'build a hello function', 'build');
console.log('build complete');

// Reload chat — the persisted session loads, fresh React tree.
await page.goto(`${URL}/chat`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await shot(page, '01-build-loaded');

await clickArtifactTab(page, 'Report');
await page.waitForTimeout(700);
await shot(page, '02-report-tab');

await clickArtifactTab(page, 'Plan');
await page.waitForTimeout(700);
await shot(page, '03-plan-tab');

await clickArtifactTab(page, 'Council');
await page.waitForTimeout(500);
await shot(page, '04-council-empty');

// 2. Council mode — start, snapshot live as it runs
const s2 = await fetch(`${URL}/api/sessions`, { method: 'POST' }).then((r) => r.json());
console.log('council session:', s2.id);
const cp = streamChat(s2.id, 'audit security of /api/payments endpoint', 'council');
await new Promise((r) => setTimeout(r, 3500));

await page.goto(`${URL}/chat`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await clickArtifactTab(page, 'Council');

for (let i = 0; i < 8; i++) {
  await page.waitForTimeout(1200);
  await shot(page, `05-council-live-${String(i).padStart(2,'0')}`);
}
await cp;

await browser.close();
console.log('done →', OUT);
