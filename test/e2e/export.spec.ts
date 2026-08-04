/* ============================================================
 * E2E: 导出流程(导出输入验证)
 *  - 标注后 storage 有数据(以 wa: 前缀存储)
 *  - 数据结构为数组,含 tag 字段
 *
 * 该测试不直接点击导出按钮(下载在 headless 下难以验证),
 * 而是验证导出管线的输入 —— storage 中的标注数据存在且结构正确。
 * 背景:popup/background 的导出逻辑从 chrome.storage.local 读取
 *       所有 wa: 前缀的键,聚合后生成 Markdown / JSON。
 *
 * 复用 G1 的 http fixture + content script 注入模式。
 * ============================================================ */
import { test, expect } from '@playwright/test';
import {
  launchExtensionContext,
  startFixtureServer,
} from '../helpers/extension-context';

test.describe('导出流程', () => {
  test('标注后 storage 有数据(导出输入)', async () => {
    const server = await startFixtureServer();
    const { context } = await launchExtensionContext();
    try {
      // storage 只能在扩展上下文(content script / service worker)访问,
      // 不能在普通页面的主世界(page.evaluate)访问 —— chrome.* 在那里为 undefined。
      // 因此通过 service worker 读取 storage。
      const sw = context.serviceWorkers()[0];

      const page = await context.newPage();
      await page.goto(server.url);

      // 等待 content script 注入(host div 出现,#wa-host 为 0×0,用 attached)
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

      // 触发 mouseup,content script 监听(250ms 防抖 + Preact 渲染)
      await page.locator('#p1').dispatchEvent('mouseup');
      await page.waitForTimeout(500);

      // 点"重点"标签按钮(穿透 open shadow DOM)
      await page.locator('[data-tag="important"]').first().click();
      await page.waitForTimeout(500);

      // 验证 storage 存在 wa: 前缀的数据(在 service worker 中执行)
      const hasData = await sw.evaluate(async () => {
        const all = await chrome.storage.local.get(null);
        return Object.keys(all).some((k) => k.startsWith('wa:'));
      });
      expect(hasData).toBe(true);

      // 验证数据结构:数组,1 条,tag 为 important
      const annotationData = await sw.evaluate(async () => {
        const all = await chrome.storage.local.get(null);
        const waKey = Object.keys(all).find((k) => k.startsWith('wa:'));
        return waKey ? all[waKey] : null;
      });
      expect(annotationData).not.toBeNull();
      expect(Array.isArray(annotationData)).toBe(true);
      expect(annotationData.length).toBe(1);
      expect(annotationData[0].tag).toBe('important');
    } finally {
      await context.close();
      server.close();
    }
  });
});
