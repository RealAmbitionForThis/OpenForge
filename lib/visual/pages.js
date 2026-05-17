import { join } from 'node:path';
import { MonitoredOperation, getRegistry } from '@openforge/agents';
import { safeEmit } from '../emit/safe-emit.js';

// Visit one page, run its actions, take initial+final screenshots plus any
// explicit "screenshot" actions in between. Never throws — failures land in
// the screenshots array as { error } entries so other pages still run.
export async function testPage(page, pageConfig, targetUrl, screenshotDir, waitAfterLoad, opts = {}) {
  const emit = safeEmit(opts.emit);
  const op = new MonitoredOperation(`screenshot: ${pageConfig.name}`, {
    timeout: 30000,
    stallThreshold: 15000,
    onStall: (ms) => {
      emit({ type: 'browser_stall', page: pageConfig.name, silent_for: ms });
    },
    onTimeout: () => {
      emit({ type: 'browser_timeout', page: pageConfig.name });
    },
  });
  const registry = getRegistry();
  registry.register(op);

  try {
    return await op.run((monitor) => testPageInner(page, pageConfig, targetUrl, screenshotDir, waitAfterLoad, monitor));
  } catch (err) {
    return [{ name: `${pageConfig.name}-error`, path: null, error: err.message }];
  } finally {
    registry.complete(op);
  }
}

async function testPageInner(page, pageConfig, targetUrl, screenshotDir, waitAfterLoad, monitor) {
  const fullUrl = new URL(pageConfig.path, targetUrl).toString();
  const screenshots = [];
  monitor.reportProgress({ stage: 'goto', url: fullUrl });

  try {
    await page.goto(fullUrl, { timeout: 15000 });
  } catch (err) {
    return [
      {
        name: `${pageConfig.name}-nav-failed`,
        path: null,
        error: `Failed to load ${fullUrl}: ${err.message}`,
      },
    ];
  }

  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(waitAfterLoad ?? 2000);

  const initialPath = join(screenshotDir, `${pageConfig.name}-initial.png`);
  await page.screenshot({ path: initialPath, fullPage: false });
  monitor.reportProgress({ stage: 'screenshot', name: 'initial' });
  screenshots.push({ name: `${pageConfig.name}-initial`, path: initialPath, action: 'page load' });

  const actions = pageConfig.actions || [];
  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    monitor.reportProgress({ stage: 'action', index: i, type: action.type });
    switch (action.type) {
      case 'click':
        try {
          await page.click(action.selector, { timeout: 5000 });
        } catch {
          screenshots.push({
            name: `${pageConfig.name}-action-${i}-fail`,
            path: null,
            error: `Could not click: ${action.selector}`,
          });
          continue;
        }
        break;
      case 'fill':
        try {
          await page.fill(action.selector, action.value);
        } catch {
          screenshots.push({
            name: `${pageConfig.name}-action-${i}-fail`,
            path: null,
            error: `Could not fill: ${action.selector}`,
          });
          continue;
        }
        break;
      case 'wait':
        await page.waitForTimeout(action.ms || 1000);
        break;
      case 'scroll':
        await page.evaluate(
          (sel) => document.querySelector(sel)?.scrollIntoView({ behavior: 'instant' }),
          action.selector,
        );
        await page.waitForTimeout(500);
        break;
      case 'hover':
        try {
          await page.hover(action.selector, { timeout: 5000 });
        } catch {
          screenshots.push({
            name: `${pageConfig.name}-action-${i}-fail`,
            path: null,
            error: `Could not hover: ${action.selector}`,
          });
          continue;
        }
        break;
      case 'screenshot': {
        const p = join(screenshotDir, `${pageConfig.name}-${action.name}.png`);
        await page.screenshot({ path: p, fullPage: false });
        screenshots.push({ name: action.name, path: p, action: action.name });
        break;
      }
      case 'wait_for':
        try {
          await page.waitForSelector(action.selector, { timeout: action.timeout || 10000 });
        } catch {
          screenshots.push({
            name: `${pageConfig.name}-action-${i}-fail`,
            path: null,
            error: `Element never appeared: ${action.selector}`,
          });
        }
        break;
      case 'keyboard':
        await page.keyboard.press(action.key);
        break;
      default:
        screenshots.push({
          name: `${pageConfig.name}-action-${i}-fail`,
          path: null,
          error: `Unknown action type: ${action.type}`,
        });
    }
  }

  const finalPath = join(screenshotDir, `${pageConfig.name}-final.png`);
  await page.screenshot({ path: finalPath, fullPage: false });
  screenshots.push({ name: `${pageConfig.name}-final`, path: finalPath, action: 'after all actions' });

  return screenshots;
}
