import { test, expect } from '@playwright/test';
import { launchExtensionContext, startFixtureServer } from '../helpers/extension-context';

// 补齐交互链路 E2E(原 annotate 只测创建,不测悬停/点击)
test.describe('高亮交互(事件委托)', () => {
  test('悬停高亮显示气泡', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });

    // 先创建一条高亮
    await page.evaluate(() => {
      const p = document.getElementById('p1')!;
      const range = document.createRange(); range.selectNodeContents(p);
      const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
    });
    await page.locator('#p1').dispatchEvent('mouseup');
    await page.waitForTimeout(500);
    await page.locator('[data-tag="important"]').click();
    await page.waitForTimeout(500);

    // 悬停高亮 → 应出现气泡
    await page.locator('mark.wa-highlight').hover();
    await page.waitForTimeout(200);
    const hasBubble = await page.evaluate(() => {
      return !!document.getElementById('wa-host')?.shadowRoot?.querySelector('.wa-bubble');
    });
    expect(hasBubble).toBe(true);

    server.close();
    await context.close();
  });

  test('点击高亮显示操作菜单', async () => {
    const { context } = await launchExtensionContext();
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
    await page.waitForTimeout(500);
    await page.locator('[data-tag="important"]').click();
    await page.waitForTimeout(500);

    // 点击高亮 → 应出现菜单
    await page.locator('mark.wa-highlight').click();
    await page.waitForTimeout(300);
    const hasMenu = await page.evaluate(() => {
      return !!document.getElementById('wa-host')?.shadowRoot?.querySelector('.wa-context-menu');
    });
    expect(hasMenu).toBe(true);

    server.close();
    await context.close();
  });

  test('刷新还原后高亮仍可交互', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });

    // 创建高亮
    await page.evaluate(() => {
      const p = document.getElementById('p1')!;
      const range = document.createRange(); range.selectNodeContents(p);
      const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
    });
    await page.locator('#p1').dispatchEvent('mouseup');
    await page.waitForTimeout(500);
    await page.locator('[data-tag="important"]').click();
    await page.waitForTimeout(500);

    // 刷新还原
    await page.reload();
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await page.waitForTimeout(1000);

    // 还原后的高亮应能悬停出气泡(事件委托自动覆盖)
    await page.locator('mark.wa-highlight').hover();
    await page.waitForTimeout(300);
    const hasBubble = await page.evaluate(() => {
      return !!document.getElementById('wa-host')?.shadowRoot?.querySelector('.wa-bubble');
    });
    expect(hasBubble).toBe(true);

    server.close();
    await context.close();
  });
});
