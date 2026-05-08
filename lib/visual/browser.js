// Wrapped so tests can stub chromium without importing the real module.
// 1280x800 at 2x scale = 2560x1600 PNGs.
export async function launchBrowser({ chromium } = {}) {
  if (!chromium) {
    const playwright = await import('playwright').catch(() => null);
    if (!playwright?.chromium) {
      throw new Error('playwright not installed. Run npm install playwright.');
    }
    chromium = playwright.chromium;
  }
  if (typeof chromium.executablePath === 'function') {
    try {
      const path = chromium.executablePath();
      if (!path) throw new Error('no path');
    } catch {
      throw new Error('Chromium not installed. Run npm run setup:browsers to install Chromium.');
    }
  }
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1280,800'],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    colorScheme: 'dark',
  });
  const page = await context.newPage();
  return { browser, context, page };
}
