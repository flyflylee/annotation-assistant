import { test, expect } from '@playwright/test';
import { launchExtensionContext, startFixtureServer } from '../helpers/extension-context';

test.describe('popup 删除确认弹窗', () => {
  test('点删除→自定义确认弹窗→确认→页面项消失+storage 清空', async () => {
    const { context, extensionId } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await page.evaluate(() => {
      const p = document.getElementById('p1')!;
      const range = document.createRange(); range.selectNodeContents(p);
      const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
    });
    await page.locator('#p1').dispatchEvent('mouseup');
    await page.waitForTimeout(600);
    await page.locator('#wa-host [data-tag="important"]').click();
    await page.waitForTimeout(800);

    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await popup.waitForTimeout(800);
    expect(await popup.locator('.page-item').count()).toBe(1);

    // hover 让 .page-item-actions 显示(CSS :hover 控制),再点删除
    await popup.locator('.page-item').hover();
    await popup.locator('.page-item-actions button:has-text("删除")').click({ force: true });
    await expect(popup.locator('.wa-confirm-dialog')).toBeVisible({ timeout: 2000 });

    // 点确认
    await popup.locator('.wa-confirm-actions button:has-text("确认")').click();
    await popup.waitForTimeout(800);

    // 页面项消失
    expect(await popup.locator('.page-item').count()).toBe(0);
    // storage 清空
    const hasData = await popup.evaluate(async () => {
      const all = await chrome.storage.local.get(null);
      return Object.keys(all).some(k => k.startsWith('wa:'));
    });
    expect(hasData).toBe(false);

    server.close();
    await context.close();
  });

  test('点删除→取消→页面项保留', async () => {
    const { context, extensionId } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await page.evaluate(() => {
      const p = document.getElementById('p1')!;
      const range = document.createRange(); range.selectNodeContents(p);
      const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
    });
    await page.locator('#p1').dispatchEvent('mouseup');
    await page.waitForTimeout(600);
    await page.locator('#wa-host [data-tag="important"]').click();
    await page.waitForTimeout(800);

    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await popup.waitForTimeout(800);

    await popup.locator('.page-item').hover();
    await popup.locator('.page-item-actions button:has-text("删除")').click({ force: true });
    await expect(popup.locator('.wa-confirm-dialog')).toBeVisible({ timeout: 2000 });
    await popup.locator('.wa-confirm-actions button:has-text("取消")').click();
    await popup.waitForTimeout(400);

    // 页面项还在
    expect(await popup.locator('.page-item').count()).toBe(1);

    server.close();
    await context.close();
  });
});
