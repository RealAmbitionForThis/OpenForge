import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), '.forge', 'smoke-shots');
mkdirSync(OUT, { recursive: true });

const URL = 'http://localhost:3100';

async function shot(page, name) {
  const path = join(OUT, `${name}.png`);
  await page.screenshot({ path, fullPage: false });
  console.log(`✓ ${name} → ${path}`);
}

async function fetchJson(p) {
  const res = await fetch(`${URL}${p}`);
  return { status: res.status, body: await res.text() };
}

async function main() {
  // 1. Verify the new monitor endpoint actually responds
  const monitor = await fetchJson('/api/monitor');
  console.log(`/api/monitor → ${monitor.status}`);
  console.log(monitor.body.slice(0, 600));

  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    colorScheme: 'dark',
  });
  const page = await context.newPage();

  try {
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await shot(page, '01-landing');

    // Send a chat message in test mode (mock LLM responds)
    const inputSel = 'textarea, input[type="text"]';
    const found = await page.$(inputSel);
    if (found) {
      await found.click();
      await found.fill('hi - smoke test the monitor system');
      await shot(page, '02-typed');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(3000);
      await shot(page, '03-after-send');
      await page.waitForTimeout(3000);
      await shot(page, '04-streaming');
    } else {
      console.log('No input found on landing page');
    }

    // Click status bar "ops:" button to open OperationPanel
    const opsBtn = await page.$('button:has-text("ops:")');
    if (opsBtn) {
      await opsBtn.click();
      await page.waitForTimeout(800);
      await shot(page, '05-operation-panel');
    } else {
      console.log('Ops button not found in status bar');
    }

    // Visit /settings
    await page.goto(`${URL}/settings`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await shot(page, '06-settings');

    console.log('\nAll screenshots saved to:', OUT);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('SMOKE FAILED:', err);
  process.exit(1);
});
