import { test, expect } from '@playwright/test';
import { launchExtensionContext, startFixtureServer } from '../helpers/extension-context';

async function createAnn(page: import('@playwright/test').Page, tag = 'important') {
  await page.evaluate(() => {
    const p = document.getElementById('p1')!;
    const range = document.createRange(); range.selectNodeContents(p);
    const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
  });
  await page.locator('#p1').dispatchEvent('mouseup');
  await page.waitForTimeout(600);
  await page.locator(`#wa-host [data-tag="${tag}"]`).click();
  await page.waitForTimeout(500);
}

// 从 service worker 给指定 tab 发消息(chrome.runtime 只在扩展上下文可用)
async function sendToTab(context: import('@playwright/test').BrowserContext, page: import('@playwright/test').Page, msg: object) {
  const sw = context.serviceWorkers()[0];
  const targetUrl = page.url();
  await sw.evaluate(async ({ url, message }) => {
    const [tab] = await chrome.tabs.query({ url });
    if (tab?.id) await chrome.tabs.sendMessage(tab.id, message);
  }, { url: targetUrl, message: msg });
}

test.describe('侧边栏 + 外部点击关闭', () => {
  test('侧边栏:打开→显示列表项→关闭', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await createAnn(page);

    // 从 SW 给 tab 发消息打开侧边栏
    await sendToTab(context, page, { action: 'toggleSidebar' });
    await page.waitForTimeout(400);

    // 侧边栏出现 + 列表项
    expect(await page.locator('#wa-host .wa-sidebar').count()).toBe(1);
    expect(await page.locator('#wa-host .wa-sidebar-item').count()).toBe(1);

    // 点关闭
    await page.locator('#wa-host .wa-sidebar-close').click();
    await page.waitForTimeout(300);
    expect(await page.locator('#wa-host .wa-sidebar').count()).toBe(0);

    server.close();
    await context.close();
  });

  test('侧边栏:列表项点击→高亮滚动到视口', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await createAnn(page);

    // 先滚到顶,确保 mark 不在视口正中
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);

    await sendToTab(context, page, { action: 'toggleSidebar' });
    await page.waitForTimeout(400);

    // 点列表项 → handleJumpToAnnotation 触发 scrollIntoView
    await page.locator('#wa-host .wa-sidebar-item').click();
    await page.waitForTimeout(800); // smooth scroll

    // mark 应在视口内(scrollIntoView 效果,比临时 wa-flash class 稳定)
    const inViewport = await page.evaluate(() => {
      const mark = document.querySelector('mark.wa-highlight');
      if (!mark) return false;
      const r = mark.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight;
    });
    expect(inViewport).toBe(true);

    server.close();
    await context.close();
  });

  test('外部点击:工具栏出现后点外部→关闭', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });

    // 选中→工具栏出现
    await page.evaluate(() => {
      const p = document.getElementById('p1')!;
      const range = document.createRange(); range.selectNodeContents(p);
      const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
    });
    await page.locator('#p1').dispatchEvent('mouseup');
    await page.waitForTimeout(600);
    expect(await page.locator('#wa-host .wa-toolbar').count()).toBe(1);

    // 点页面其他地方(h2 标题)
    await page.locator('#title').click();
    await page.waitForTimeout(400);

    // 工具栏关闭
    expect(await page.locator('#wa-host .wa-toolbar').count()).toBe(0);

    server.close();
    await context.close();
  });

  test('外部点击:菜单出现后点外部→关闭', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await createAnn(page);

    // 点高亮→菜单出现
    await page.locator('mark.wa-highlight').click();
    await page.waitForTimeout(300);
    expect(await page.locator('#wa-host .wa-context-menu').count()).toBe(1);

    // 点外部
    await page.locator('#title').click();
    await page.waitForTimeout(400);
    expect(await page.locator('#wa-host .wa-context-menu').count()).toBe(0);

    server.close();
    await context.close();
  });
});
