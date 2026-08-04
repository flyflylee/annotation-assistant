/* ============================================================
 * E2E: Popup 页面
 *  - 加载并显示标题 / 版本
 *  - 显示导出按钮(导出本页 / 导出全部)
 *  - 显示"查看本页标注"按钮
 *  - 空状态显示提示
 *
 * popup URL: chrome-extension://<extensionId>/popup.html
 * (manifest action.default_popup = "popup.html")
 *
 * Preact 渲染是异步的 —— goto 等待 load 事件后,渲染才发生,
 * 因此使用 expect(...).toBeVisible({ timeout: 5000 }) 等待渲染完成。
 *
 * 每个 launchExtensionContext 使用新的 persistent context(临时目录),
 * storage 是干净的,空状态测试可靠。
 * ============================================================ */
import { test, expect } from '@playwright/test';
import { launchExtensionContext } from '../helpers/extension-context';

test.describe('Popup', () => {
  test('加载并显示标题', async () => {
    const { context, extensionId } = await launchExtensionContext();
    try {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/popup.html`);

      await expect(page.locator('.logo')).toContainText('网页标注助手', {
        timeout: 5000,
      });
      await expect(page.locator('.version')).toContainText('v1.0');
    } finally {
      await context.close();
    }
  });

  test('显示导出按钮', async () => {
    const { context, extensionId } = await launchExtensionContext();
    try {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/popup.html`);

      await expect(page.getByText('导出本页')).toBeVisible({ timeout: 5000 });
      await expect(page.getByText('导出全部')).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('显示查看本页标注按钮', async () => {
    const { context, extensionId } = await launchExtensionContext();
    try {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/popup.html`);

      await expect(page.getByText('查看本页标注')).toBeVisible({
        timeout: 5000,
      });
    } finally {
      await context.close();
    }
  });

  test('空状态显示提示', async () => {
    const { context, extensionId } = await launchExtensionContext();
    try {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/popup.html`);

      // 干净 storage → pages 为空 → 显示空状态文案
      await expect(
        page.getByText(/还没有任何标注|选中网页文字/),
      ).toBeVisible({ timeout: 5000 });
    } finally {
      await context.close();
    }
  });
});
