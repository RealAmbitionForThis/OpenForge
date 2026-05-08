import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), '.forge', 'smoke-v2');
mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:3100';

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

// ---- 1. Build mode (default) — markdown + report inline ----
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);

const input = await page.$('textarea, input[type="text"]');
await input.click();
await input.fill('build a hello function');
await page.keyboard.press('Enter');

// Wait for full pipeline including report
for (let i = 0; i < 15; i++) {
  await page.waitForTimeout(500);
}
await shot(page, '01-build-with-report-panel');

// Click the Report tab explicitly
const reportTab = await page.$('button:has-text("Report")');
if (reportTab) { await reportTab.click(); await page.waitForTimeout(400); }
await shot(page, '02-report-tab');

// Click Plan tab
const planTab = await page.$('button:has-text("Plan")');
if (planTab) { await planTab.click(); await page.waitForTimeout(400); }
await shot(page, '03-plan-tab-with-mode');

// ---- 2. Council mode — show debate live ----
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1000);

// switch mode to council via sidebar
const councilModeBtn = await page.$('button:has-text("Council")');
if (councilModeBtn) { await councilModeBtn.click(); await page.waitForTimeout(300); }

const input2 = await page.$('textarea, input[type="text"]');
await input2.click();
await input2.fill('audit security of /api/payments');
await page.keyboard.press('Enter');

for (let i = 0; i < 6; i++) {
  await page.waitForTimeout(700);
  await shot(page, `04-council-${String(i).padStart(2,'0')}`);
}

await browser.close();
console.log('done →', OUT);
