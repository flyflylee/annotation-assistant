import { chromium, type LaunchOptions, type BrowserContext } from '@playwright/test';
import path from 'node:path';

const extensionPath = path.resolve('.output/chrome-mv3');

export async function launchExtensionContext(): Promise<{
  context: BrowserContext;
  extensionId: string;
}> {
  const launchOpts: LaunchOptions = {
    headless: true,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--no-sandbox',
    ],
  };
  const context = await chromium.launchPersistentContext('', launchOpts);

  // 等待 service worker 就绪,提取 extension id
  let sw;
  for (let i = 0; i < 30; i++) {
    [sw] = context.serviceWorkers();
    if (sw) break;
    await context.waitForEvent('serviceworker', { timeout: 1000 }).catch(() => {});
  }
  if (!sw) throw new Error('service worker 未启动');
  const extensionId = sw.url().split('/')[2];
  return { context, extensionId };
}

export async function openFixturePage(context: BrowserContext) {
  const page = await context.newPage();
  const fixtureUrl = 'file://' + path.resolve('test/helpers/fixture-page.html');
  await page.goto(fixtureUrl);
  return page;
}
