import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), '.forge', 'smoke-shots');
mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:3100';

async function shot(page, name) {
  const path = join(OUT, `${name}.png`);
  await page.screenshot({ path, fullPage: false });
  console.log(`✓ ${name}`);
}

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
});
const page = await ctx.newPage();

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);

// Open the operation panel BEFORE sending so active ops appear during the run
const opsBtn = await page.$('button:has-text("ops:")');
if (opsBtn) await opsBtn.click();
await page.waitForTimeout(300);

// Send message
const input = await page.$('textarea, input[type="text"]');
await input.click();
await input.fill('build a hello function');
await page.keyboard.press('Enter');

// Capture during streaming — try several time-points
for (let i = 0; i < 6; i++) {
  await page.waitForTimeout(400);
  await shot(page, `live-${String(i).padStart(2, '0')}`);
}

await browser.close();
console.log('done →', OUT);
