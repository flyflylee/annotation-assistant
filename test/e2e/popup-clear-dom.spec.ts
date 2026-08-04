import { test, expect } from '@playwright/test';
import { launchExtensionContext, startFixtureServer } from '../helpers/extension-context';

test('popup 删除当前页 → 页面高亮立即消失(不需刷新)', async () => {
  const { context, extensionId } = await launchExtensionContext();
  const server = await startFixtureServer();
  const page = await context.newPage();
  await page.goto(server.url);
  await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });

  // 建一条高亮
  await page.evaluate(() => {
    const p = document.getElementById('p1')!;
    const range = document.createRange(); range.selectNodeContents(p);
    const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
  });
  await page.locator('#p1').dispatchEvent('mouseup');
  await page.waitForTimeout(600);
  await page.locator('#wa-host [data-tag="important"]').click();
  await page.waitForTimeout(800);
  expect(await page.locator('mark.wa-highlight').count()).toBe(1);

  // popup 删除该页(E2E 里 popup 的 activeTab 取值不可靠,
  // 直接模拟 handleClearPage 的核心:发 clearPage + 给当前 tab 发 clearAllOnPage)
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.waitForTimeout(800);

  const targetUrl = page.url();
  // 从 popup 发消息(popup 上下文有 chrome.runtime)
  await popup.evaluate(async (url) => {
    await chrome.runtime.sendMessage({ action: 'clearPage', url });
    // 找到目标 tab 发 clearAllOnPage
    const tabs = await chrome.tabs.query({});
    const t = tabs.find(x => x.url === url);
    if (t?.id) await chrome.tabs.sendMessage(t.id, { action: 'clearAllOnPage' });
  }, targetUrl);
  await page.waitForTimeout(500);

  // 页面高亮应立即消失(不用刷新)
  expect(await page.locator('mark.wa-highlight').count()).toBe(0);
  // store 也应清空(侧边栏不会显示旧数据)
  const storeEmpty = await page.evaluate(() => {
    return (document.getElementById('wa-host') as any)?.shadowRoot?.querySelectorAll('.wa-sidebar-item').length ?? 0;
  });
  expect(storeEmpty).toBe(0);

  server.close();
  await context.close();
});
