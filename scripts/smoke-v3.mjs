import { chromium } from 'playwright';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), '.forge', 'smoke-v3');
mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:3100';

// Don't wipe — let server create a fresh session via API. Just create one.

async function shot(page, name) {
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false });
  console.log(`✓ ${name}`);
}

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
});
const page = await ctx.newPage();

// Build flow with fresh session — POST creates one.
const created = await fetch(`${URL}/api/sessions`, { method: 'POST' }).then((r) => r.json()).catch(() => null);
console.log('created session:', created?.id);

await page.goto(`${URL}/chat`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2000);

const input = await page.waitForSelector('textarea, input[type="text"]', { timeout: 5000 }).catch(() => null);
if (!input) {
  await page.screenshot({ path: join(OUT, '00-no-input.png') });
  console.error('no input found');
  await browser.close();
  process.exit(1);
}
await input.click();
await input.fill('build a hello function');
await page.keyboard.press('Enter');

// Capture during streaming + after report ready
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(700);
  await shot(page, `01-build-${String(i).padStart(2,'0')}`);
}

// Click the Report tab in the artifact panel (located in top-right area, NOT sidebar)
// The artifact tabs are inside a div near the right panel. Use a more specific selector.
const reportTab = await page.$('div[style*="border-bottom"] >> button:has-text("Report")');
if (reportTab) {
  await reportTab.click();
  await page.waitForTimeout(500);
  await shot(page, '02-report-tab-content');
}

const planTab = await page.$('div[style*="border-bottom"] >> button:has-text("Plan")');
if (planTab) {
  await planTab.click();
  await page.waitForTimeout(500);
  await shot(page, '03-plan-tab-content');
}

await browser.close();
console.log('done →', OUT);
