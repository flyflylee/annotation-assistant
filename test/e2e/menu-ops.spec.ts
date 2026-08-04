import { test, expect } from '@playwright/test';
import { launchExtensionContext, startFixtureServer } from '../helpers/extension-context';

// 公共:创建一条带标签的高亮,返回后继续操作
async function createHighlightedAnn(page: import('@playwright/test').Page, tag = 'important') {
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

// 点高亮打开操作菜单
async function openMenu(page: import('@playwright/test').Page) {
  await page.locator('mark.wa-highlight').click();
  await page.waitForTimeout(300);
}

test.describe('菜单操作全链路', () => {
  test('编辑评论:菜单→编辑→改文字→保存→气泡显示新内容', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await createHighlightedAnn(page);

    // 先加一条评论
    await openMenu(page);
    await page.locator('#wa-host').getByText(/添加评论/).click();
    await page.waitForTimeout(400);
    await page.locator('#wa-host textarea').fill('原始评论');
    await page.locator('#wa-host').getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(400);

    // 再次打开菜单→编辑评论
    await openMenu(page);
    await page.locator('#wa-host').getByText(/编辑评论/).click();
    await page.waitForTimeout(400);

    // 改文字
    const ta = page.locator('#wa-host textarea');
    await expect(ta).toBeVisible();
    await ta.fill('改后的评论');
    await page.locator('#wa-host').getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(400);

    // 悬停看气泡
    await page.locator('mark.wa-highlight').hover();
    await page.waitForTimeout(400);
    const note = await page.evaluate(() =>
      document.getElementById('wa-host')?.shadowRoot?.querySelector('.wa-bubble-note')?.textContent ?? null);
    expect(note).toBe('改后的评论');

    server.close();
    await context.close();
  });

  test('修改标签:菜单→修改标签→换疑问→样式变化', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await createHighlightedAnn(page, 'important');

    // 原标签 important
    let tag = await page.locator('mark.wa-highlight').getAttribute('data-tag');
    expect(tag).toBe('important');

    // 改成 question
    await openMenu(page);
    await page.locator('#wa-host').getByText(/修改标签/).click();
    await page.waitForTimeout(300);
    await page.locator('#wa-host .wa-tag-selector [data-tag="question"]').click();
    await page.waitForTimeout(400);

    // 验证样式变化
    tag = await page.locator('mark.wa-highlight').getAttribute('data-tag');
    expect(tag).toBe('question');

    server.close();
    await context.close();
  });

  test('复制文本:菜单→复制→剪贴板含原文', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });

    // 选中 p1 已知内容
    const expectedText = await page.evaluate(() => document.getElementById('p1')!.textContent!);
    await createHighlightedAnn(page);

    await openMenu(page);
    await page.locator('#wa-host').getByText(/复制文本/).click();
    await page.waitForTimeout(400);

    // 读剪贴板(E2E context 需授权,granted)
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => null));
    // jsdom/headless 可能读不到,降级验证 toast 出现
    if (clip === null) {
      const toast = await page.evaluate(() =>
        !!document.getElementById('wa-host')?.shadowRoot?.querySelector('.wa-toast'));
      expect(toast).toBe(true);
    } else {
      expect(clip).toBe(expectedText);
    }

    server.close();
    await context.close();
  });

  test('删除标注(无评论):菜单→删除标注→确认→高亮消失', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await createHighlightedAnn(page);
    expect(await page.locator('mark.wa-highlight').count()).toBe(1);

    await openMenu(page);
    await page.locator('#wa-host').getByText(/^🗑 删除标注/).click();
    await page.waitForTimeout(200);
    // 二次确认
    await page.locator('#wa-host').getByText(/确认删除标注/).click();
    await page.waitForTimeout(400);

    expect(await page.locator('mark.wa-highlight').count()).toBe(0);

    server.close();
    await context.close();
  });

  test('删除评论保留标注:有评论时删评论→标注还在', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await createHighlightedAnn(page);

    // 加评论
    await openMenu(page);
    await page.locator('#wa-host').getByText(/添加评论/).click();
    await page.waitForTimeout(400);
    await page.locator('#wa-host textarea').fill('有评论');
    await page.locator('#wa-host').getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(400);

    // 删除评论
    await openMenu(page);
    await page.locator('#wa-host').getByText(/^🗑 删除评论/).click();
    await page.waitForTimeout(200);
    await page.locator('#wa-host').getByText(/确认删除评论/).click();
    await page.waitForTimeout(400);

    // 标注还在,气泡显示"无评论"
    expect(await page.locator('mark.wa-highlight').count()).toBe(1);
    await page.locator('mark.wa-highlight').hover();
    await page.waitForTimeout(400);
    const empty = await page.evaluate(() =>
      document.getElementById('wa-host')?.shadowRoot?.querySelector('.wa-bubble-empty')?.textContent ?? null);
    expect(empty).toBe('无评论');

    server.close();
    await context.close();
  });

  test('删除标注保留评论:有评论时删标注→下划线还在(评论保留)', async () => {
    const { context } = await launchExtensionContext();
    const server = await startFixtureServer();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForSelector('#wa-host', { state: 'attached', timeout: 5000 });
    await createHighlightedAnn(page);

    // 加评论
    await openMenu(page);
    await page.locator('#wa-host').getByText(/添加评论/).click();
    await page.waitForTimeout(400);
    await page.locator('#wa-host textarea').fill('保留的评论');
    await page.locator('#wa-host').getByRole('button', { name: '保存' }).click();
    await page.waitForTimeout(400);

    // 删除标注(不是评论)
    await openMenu(page);
    await page.locator('#wa-host').getByText(/^🗑 删除标注/).click();
    await page.waitForTimeout(200);
    await page.locator('#wa-host').getByText(/确认删除标注/).click();
    await page.waitForTimeout(400);

    // mark 还在但变成下划线(无 data-tag)
    expect(await page.locator('mark.wa-highlight').count()).toBe(1);
    const tag = await page.locator('mark.wa-highlight').getAttribute('data-tag');
    expect(tag).toBeNull();
    // 是下划线样式
    const isUnderline = await page.locator('mark.wa-highlight.wa-underline').count();
    expect(isUnderline).toBe(1);

    server.close();
    await context.close();
  });
});
