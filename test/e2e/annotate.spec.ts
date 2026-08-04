/* ============================================================
 * E2E: 标注全流程
 *  - 选中文字 → 点标签 → 高亮出现
 *  - 刷新页面后高亮还原
 *
 * 说明:
 *  Chrome 默认不允许扩展 content script 注入 file:// 页面,
 *  即使加了 `--allow-file-access-from-files`。因此本测试通过
 *  本地 http 服务(startFixtureServer)提供 fixture 页面,
 *  content script 会按 <all_urls> 正常注入。
 *
 *  UI 在 Shadow DOM 内(模式 open),Playwright 的 CSS/text
 *  locator 会自动穿透 open shadow root,因此可以直接用
 *  page.locator('.wa-toolbar')、page.getByRole 等。
 * ============================================================ */
import { test, expect } from '@playwright/test';
import {
  launchExtensionContext,
  startFixtureServer,
} from '../helpers/extension-context';

// 每个测试启动自己的 http 服务 + 扩展上下文,
// 避免状态(高亮/存储)互相干扰。

test.describe('标注全流程', () => {
  test('选中文字 → 点标签 → 高亮出现', async () => {
    const server = await startFixtureServer();
    try {
      const { context } = await launchExtensionContext();
      try {
        const page = await context.newPage();
        await page.goto(server.url);

        // 等待 content script 注入(host div 出现)
        await page.waitForSelector('#wa-host', { state: 'attached', timeout: 8000 });

        // 选中第一段文字
        await page.evaluate(() => {
          const p = document.getElementById('p1')!;
          const range = document.createRange();
          range.selectNodeContents(p);
          const sel = window.getSelection()!;
          sel.removeAllRanges();
          sel.addRange(range);
        });

        // 触发 mouseup,content script 监听(250ms 防抖)
        await page.locator('#p1').dispatchEvent('mouseup');

        // 等待工具栏出现(Shadow DOM 内,Playwright 自动穿透 open shadow)
        const toolbar = page.locator('.wa-toolbar');
        await expect(toolbar).toBeVisible({ timeout: 5000 });

        // 点"重点"标签按钮(在 shadow DOM 内)
        await page.locator('[data-tag="important"]').first().click();

        // 验证高亮 DOM 出现(light DOM 里的 mark)
        await expect(
          page.locator('mark.wa-highlight[data-tag="important"]'),
        ).toHaveCount(1, { timeout: 5000 });
      } finally {
        await context.close();
      }
    } finally {
      server.close();
    }
  });

  test('刷新页面后高亮还原', async () => {
    const server = await startFixtureServer();
    const { context } = await launchExtensionContext();
    try {
      const page = await context.newPage();

      // 先添加一条标注
      await page.goto(server.url);
      await page.waitForSelector('#wa-host', { state: 'attached', timeout: 8000 });
      await page.evaluate(() => {
        const p = document.getElementById('p1')!;
        const range = document.createRange();
        range.selectNodeContents(p);
        const sel = window.getSelection()!;
        sel.removeAllRanges();
        sel.addRange(range);
      });
      await page.locator('#p1').dispatchEvent('mouseup');
      await expect(page.locator('.wa-toolbar')).toBeVisible({ timeout: 5000 });
      await page.locator('[data-tag="important"]').first().click();

      // 验证已添加
      await expect(page.locator('mark.wa-highlight')).toHaveCount(1, {
        timeout: 5000,
      });

      // 刷新
      await page.reload();
      await page.waitForSelector('#wa-host', { state: 'attached', timeout: 8000 });

      // 等还原(content script 加载 + loadAnnotations + restoreAnnotation)
      await expect(page.locator('mark.wa-highlight')).toHaveCount(1, {
        timeout: 8000,
      });
    } finally {
      await context.close();
      server.close();
    }
  });
});
