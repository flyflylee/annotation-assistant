import { test, expect } from '@playwright/test';
import { launchExtensionContext, startFixtureServer } from '../helpers/extension-context';

// 完整评论链路:选中 → 点写评论 → 输入框出现 → 输入 → 保存 → 刷新后还在
// 这条测试覆盖之前所有 E2E 漏掉的"输入框是否出现"
test.describe('评论完整链路', () => {
  test('点写评论后输入框出现且能输入保存', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });

    // 选中文字
    await page.evaluate(() => {
      const p = document.getElementById('p1')!;
      const range = document.createRange(); range.selectNodeContents(p);
      const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
    });
    await page.locator('#p1').dispatchEvent('mouseup');
    await page.waitForTimeout(600);

    // 点"写评论"按钮
    await page.locator('#wa-host').getByText(/写评论/).click();
    await page.waitForTimeout(600);

    // 输入框必须出现(这就是之前漏测的关键断言)
    const textarea = page.locator('#wa-host textarea');
    await expect(textarea).toBeVisible({ timeout: 3000 });

    // 能输入文字
    await textarea.fill('这是一条测试评论');
    await page.waitForTimeout(200);

    // 点保存
    await page.locator('#wa-host').getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(500);

    // 验证 storage 里确实存了评论
    const sw = context.serviceWorkers()[0];
    const stored = await sw.evaluate(async () => {
      const all = await chrome.storage.local.get(null);
      const waKey = Object.keys(all).find(k => k.startsWith('wa:'));
      if (!waKey) return null;
      const list = all[waKey] as Array<{ note?: string }>;
      return list?.[0]?.note ?? null;
    });
    expect(stored).toBe('这是一条测试评论');

    server.close();
    await context.close();
  });

  test('刷新后评论仍在(悬停高亮看到评论内容)', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });

    // 创建带评论的标注
    await page.evaluate(() => {
      const p = document.getElementById('p1')!;
      const range = document.createRange(); range.selectNodeContents(p);
      const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range);
    });
    await page.locator('#p1').dispatchEvent('mouseup');
    await page.waitForTimeout(600);
    await page.locator('#wa-host').getByText(/写评论/).click();
    await page.waitForTimeout(600);
    await page.locator('#wa-host textarea').fill('刷新后应该还在的评论');
    await page.locator('#wa-host').getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(500);

    // 刷新
    await page.reload();
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await page.waitForTimeout(1500);

    // 悬停高亮,气泡应显示评论内容
    await page.locator('mark.wa-highlight').hover();
    await page.waitForTimeout(400);
    const bubbleNote = await page.evaluate(() => {
      const note = document.getElementById('wa-host')?.shadowRoot?.querySelector('.wa-bubble-note');
      return note?.textContent ?? null;
    });
    expect(bubbleNote).toBe('刷新后应该还在的评论');

    server.close();
    await context.close();
  });
});
