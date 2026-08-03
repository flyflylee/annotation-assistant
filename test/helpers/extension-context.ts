import { chromium, type LaunchOptions, type BrowserContext } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const extensionPath = path.resolve('.output/chrome-mv3');
const fixturePath = path.resolve('test/helpers/fixture-page.html');

export async function launchExtensionContext(): Promise<{
  context: BrowserContext;
  extensionId: string;
}> {
  const launchOpts: LaunchOptions = {
    headless: true,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      // 允许 content script 注入 file:// 页面(fixture-page.html)
      '--allow-file-access-from-files',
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
  const fixtureUrl = 'file://' + fixturePath;
  await page.goto(fixtureUrl);
  return page;
}

/**
 * 启动一个本地 http 服务来提供 fixture-page.html。
 * 用于 file:// 注入不可靠时(content script 默认不注入 file://)的可靠回退。
 *
 * 用法:
 *   const server = await startFixtureServer();
 *   const page = await context.newPage();
 *   await page.goto(server.url);
 *   ...
 *   server.close();
 */
export function startFixtureServer(): Promise<{ url: string; close: () => void }> {
  const server = http.createServer((_req, res) => {
    try {
      const content = fs.readFileSync(fixturePath);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(content);
    } catch (err) {
      res.statusCode = 500;
      res.end(String(err));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({
        url: `http://localhost:${addr.port}/`,
        close: () => server.close(),
      });
    });
  });
}
