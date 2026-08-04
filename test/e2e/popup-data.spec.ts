import { test, expect } from '@playwright/test';
import { launchExtensionContext, startFixtureServer } from '../helpers/extension-context';

// 在页面创建若干标注,返回 context/server/page 供 popup 测试用
async function setupWithAnnotations(context: import('@playwright/test').BrowserContext, server: { url: string; close: () => void }) {
  const page = await context.newPage();
  await page.goto(server.url);
  await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
  // 在 p1 建一条 important
  await page.evaluate(() => {
    const p = document.getElementById('p1')!;
    const range = document.createRange(); range.selectNodeContents(p);
    const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
  });
  await page.locator('#p1').dispatchEvent('mouseup');
  await page.waitForTimeout(600);
  await page.locator('#wa-host [data-tag="important"]').click();
  await page.waitForTimeout(500);
  return page;
}

test.describe('popup 数据与导出', () => {
  // 从 popup page 发消息(popup 上下文有 chrome.runtime,能到 background)
  async function openPopup(context: import('@playwright/test').BrowserContext, extensionId: string) {
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await popup.waitForTimeout(500);
    return popup;
  }

  test('导出 Markdown:内容含标题/标签统计', async () => {
    const { context, extensionId } = await launchExtensionContext();
    const server = await startFixtureServer();
    await setupWithAnnotations(context, server);

    const popup = await openPopup(context, extensionId);
    const res = await popup.evaluate(async () => {
      return await chrome.runtime.sendMessage({ action: 'exportAll', format: 'markdown' });
    });
    expect(res.ok).toBe(true);
    expect(res.content).toContain('# 网页标注导出');
    expect(res.filename).toMatch(/\.md$/);

    server.close();
    await context.close();
  });

  test('导出 JSON:结构含 meta + annotations', async () => {
    const { context, extensionId } = await launchExtensionContext();
    const server = await startFixtureServer();
    await setupWithAnnotations(context, server);

    const popup = await openPopup(context, extensionId);
    const res = await popup.evaluate(async () => {
      return await chrome.runtime.sendMessage({ action: 'exportAll', format: 'json' });
    });
    expect(res.ok).toBe(true);
    const parsed = JSON.parse(res.content);
    expect(parsed.meta.total).toBe(1);
    expect(parsed.meta.version).toBe('1.0.0');
    expect(Array.isArray(parsed.annotations)).toBe(true);
    expect(parsed.annotations[0].tag).toBe('important');
    expect(res.filename).toMatch(/\.json$/);

    server.close();
    await context.close();
  });

  test('getAllPages:返回已标注页面', async () => {
    const { context, extensionId } = await launchExtensionContext();
    const server = await startFixtureServer();
    await setupWithAnnotations(context, server);

    const popup = await openPopup(context, extensionId);
    const res = await popup.evaluate(async () => {
      return await chrome.runtime.sendMessage({ action: 'getAllPages' });
    });
    expect(res.pages.length).toBe(1);
    expect(res.pages[0].count).toBe(1);
    expect(res.pages[0].tagCount).toBe(1);

    server.close();
    await context.close();
  });

  test('clearAll:storage 清空', async () => {
    const { context, extensionId } = await launchExtensionContext();
    const server = await startFixtureServer();
    await setupWithAnnotations(context, server);

    const popup = await openPopup(context, extensionId);
    await popup.evaluate(async () => {
      await chrome.runtime.sendMessage({ action: 'clearAll' });
    });
    await popup.waitForTimeout(300);

    const hasData = await popup.evaluate(async () => {
      const all = await chrome.storage.local.get(null);
      return Object.keys(all).some(k => k.startsWith('wa:'));
    });
    expect(hasData).toBe(false);

    server.close();
    await context.close();
  });
});
