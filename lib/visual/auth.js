import { join, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function handleAuth(auth, page, context, targetUrl, projectRoot) {
  if (!auth || auth.type === 'none') return;

  if (auth.type === 'basic') {
    const userEnv = auth.username_env || auth.basic?.username_env;
    const passEnv = auth.password_env || auth.basic?.password_env;
    const user = process.env[userEnv];
    const pass = process.env[passEnv];
    await context.setExtraHTTPHeaders({
      Authorization: 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64'),
    });
    return;
  }

  if (auth.type === 'bearer') {
    const tokenEnv = auth.token_env || auth.bearer?.token_env;
    await context.setExtraHTTPHeaders({
      Authorization: `Bearer ${process.env[tokenEnv]}`,
    });
    return;
  }

  if (auth.type === 'cookie') {
    const userEnv = auth.username_env || auth.cookie?.username_env;
    const passEnv = auth.password_env || auth.cookie?.password_env;
    const loginUrl = new URL(auth.login_url, targetUrl).toString();
    await page.goto(loginUrl);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.fill(auth.username_field, process.env[userEnv]);
    await page.fill(auth.password_field, process.env[passEnv]);
    await page.click(auth.submit_selector);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(1000);
    if (page.url().includes(auth.login_url)) {
      throw new Error('Login failed — still on login page after submit');
    }
    return;
  }

  if (auth.type === 'custom') {
    const scriptRel = auth.script || auth.custom?.script;
    const scriptPath = isAbsolute(scriptRel) ? scriptRel : join(projectRoot, scriptRel);
    // webpackIgnore: dynamic user script imported at runtime, not bundled.
    const mod = await import(/* webpackIgnore: true */ pathToFileURL(scriptPath).href);
    const fn = mod.default || mod.authenticate;
    if (typeof fn !== 'function') {
      throw new Error(`Custom auth script ${scriptPath} must export a default async function`);
    }
    await fn(page, context);
    return;
  }

  throw new Error(`Unknown auth type: ${auth.type}`);
}
