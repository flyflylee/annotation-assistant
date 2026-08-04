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

test.describe('写评论取消 + 标签移除', () => {
  test('写评论取消:选中→写评论→取消→临时下划线消失且未入库', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });

    // 选中→写评论
    await page.evaluate(() => {
      const p = document.getElementById('p1')!;
      const range = document.createRange(); range.selectNodeContents(p);
      const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
    });
    await page.locator('#p1').dispatchEvent('mouseup');
    await page.waitForTimeout(600);
    await page.locator('#wa-host').getByText(/写评论/).click();
    await page.waitForTimeout(500);

    // 此时出现临时下划线
    expect(await page.locator('mark.wa-highlight').count()).toBe(1);

    // 点取消
    await page.locator('#wa-host').getByRole('button', { name: '取消' }).click();
    await page.waitForTimeout(400);

    // 下划线消失
    expect(await page.locator('mark.wa-highlight').count()).toBe(0);

    // storage 没入库
    const sw = context.serviceWorkers()[0];
    const stored = await sw.evaluate(async () => {
      const all = await chrome.storage.local.get(null);
      return Object.keys(all).some(k => k.startsWith('wa:'));
    });
    expect(stored).toBe(false);

    server.close();
    await context.close();
  });

  test('移除标签(有评论):变下划线,评论保留', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await createAnn(page);

    // 加评论
    await page.locator('mark.wa-highlight').click();
    await page.waitForTimeout(300);
    await page.locator('#wa-host').getByText(/添加评论/).click();
    await page.waitForTimeout(400);
    await page.locator('#wa-host textarea').fill('要保留的评论');
    await page.locator('#wa-host').getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(400);

    // 菜单→修改标签→移除标签
    await page.locator('mark.wa-highlight').click();
    await page.waitForTimeout(300);
    await page.locator('#wa-host').getByText(/修改标签/).click();
    await page.waitForTimeout(300);
    await page.locator('#wa-host').getByText(/移除标签/).click();
    await page.waitForTimeout(400);

    // 变下划线(无 data-tag),评论还在
    expect(await page.locator('mark.wa-highlight').count()).toBe(1);
    expect(await page.locator('mark.wa-highlight').getAttribute('data-tag')).toBeNull();
    await page.locator('mark.wa-highlight').hover();
    await page.waitForTimeout(400);
    const note = await page.evaluate(() =>
      document.getElementById('wa-host')?.shadowRoot?.querySelector('.wa-bubble-note')?.textContent ?? null);
    expect(note).toBe('要保留的评论');

    server.close();
    await context.close();
  });

  test('移除标签(无评论):整个删除', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await createAnn(page);
    expect(await page.locator('mark.wa-highlight').count()).toBe(1);

    // 菜单→修改标签→移除标签
    await page.locator('mark.wa-highlight').click();
    await page.waitForTimeout(300);
    await page.locator('#wa-host').getByText(/修改标签/).click();
    await page.waitForTimeout(300);
    await page.locator('#wa-host').getByText(/移除标签/).click();
    await page.waitForTimeout(400);

    // 整个删除
    expect(await page.locator('mark.wa-highlight').count()).toBe(0);

    server.close();
    await context.close();
  });
});
