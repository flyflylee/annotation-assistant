/* ============================================================
 * 网页标注助手 - Background Service Worker (WXT entrypoint)
 * 职责：右键菜单、消息路由、数据导出、文件下载
 *
 * 由根目录旧 background.js 迁移而来:
 *  - chrome.* (回调式) → browser (Promise, from wxt/browser)
 *  - 内联 TAGS / export / makeFilename → 复用 lib/
 * ============================================================ */
import { browser } from 'wxt/browser';
import { TAGS } from '../lib/types';
import {
  exportAsJSON,
  exportAsMarkdown,
  makeFilename,
} from '../lib/markdown';
import { getAllAnnotations, getAllPages, getAnnotations } from '../lib/storage';

export default defineBackground(() => {
  // ============================================================
  // 安装时初始化右键菜单
  // ============================================================
  browser.runtime.onInstalled.addListener(() => {
    // 右键菜单：打开侧边栏
    browser.contextMenus.create({
      id: 'wa-toggle-sidebar',
      title: '打开标注侧边栏',
      contexts: ['page', 'selection'],
    });

    // 右键菜单：对选中文本快速标注（父菜单必须先创建）
    browser.contextMenus.create({
      id: 'wa-tag-parent',
      title: '快速标注为...',
      contexts: ['selection'],
    });

    for (const [key, tag] of Object.entries(TAGS)) {
      browser.contextMenus.create({
        id: 'wa-tag-' + key,
        parentId: 'wa-tag-parent',
        title: tag.icon + ' ' + tag.name,
        contexts: ['selection'],
      });
    }
  });

  // ============================================================
  // 右键菜单点击处理
  // ============================================================

  // 检查 tab 是否可操作（id 有效 + 是 http/https 页面）
  function isTabValid(tab: { id?: number; url?: string } | undefined): boolean {
    if (!tab || typeof tab.id !== 'number' || tab.id <= 0) return false;
    if (!tab.url) return false;
    return /^https?:\/\//i.test(tab.url);
  }

  // 向 content script 发消息，失败则注入后重试
  // (content script 可能尚未注入到安装前已打开的页面，故懒注入)
  async function sendToContent(tabId: number, message: unknown) {
    try {
      return await browser.tabs.sendMessage(tabId, message);
    } catch {
      // content script 未注入，手动注入后重试
      // 注: 路径指向 Phase E 将迁移的 content-script 入口;
      // 当前 content-script 尚非 WXT entrypoint, WXT 的 ScriptPublicPath
      // 类型仅识别已注册产物(此刻仅 /background.js), 故对 files 做局部断言,
      // 待 Phase E 迁移后可移除断言。
      try {
        await browser.scripting.executeScript({
          target: { tabId },
          files: ['content-scripts/content.js'],
        } as unknown as Parameters<typeof browser.scripting.executeScript>[0]);
        await browser.scripting.insertCSS({
          target: { tabId },
          files: ['content-scripts/content.css'],
        } as unknown as Parameters<typeof browser.scripting.insertCSS>[0]);
        return await browser.tabs.sendMessage(tabId, message);
      } catch {
        console.warn('[WA] 无法与页面通信');
        return null;
      }
    }
  }

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    // 校验 tab 有效性，避免在 chrome:// 等特殊页面报错
    if (!isTabValid(tab)) {
      console.log('[WA] 当前页面不支持标注（可能是浏览器内置页面）');
      return;
    }

    if (info.menuItemId === 'wa-toggle-sidebar') {
      await sendToContent(tab!.id!, { action: 'toggleSidebar' });
    } else if (String(info.menuItemId).startsWith('wa-tag-')) {
      const tag = String(info.menuItemId).replace('wa-tag-', '');
      await sendToContent(tab!.id!, {
        action: 'quickTag',
        tag,
        selectedText: info.selectionText,
      });
    }
  });

  // ============================================================
  // 消息路由
  // ============================================================
  browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.action) return;

    // 导出所有标注
    if (msg.action === 'exportAll') {
      (async () => {
        const all = await getAllAnnotations();
        if (all.length === 0) {
          return sendResponse({ ok: false, error: '没有可导出的标注' });
        }
        const fmt = msg.format || 'json';
        sendResponse({
          ok: true,
          content: fmt === 'json' ? exportAsJSON(all) : exportAsMarkdown(all),
          filename: makeFilename('all', fmt === 'json' ? 'json' : 'md'),
        });
      })();
      return true;
    }

    // 导出指定页面的标注
    if (msg.action === 'exportPage') {
      (async () => {
        const list = await getAnnotations(msg.url);
        if (list.length === 0) {
          return sendResponse({ ok: false, error: '该页面没有标注' });
        }
        const fmt = msg.format || 'json';
        sendResponse({
          ok: true,
          content: fmt === 'json' ? exportAsJSON(list) : exportAsMarkdown(list),
          filename: makeFilename(list[0].title || 'page', fmt === 'json' ? 'json' : 'md'),
        });
      })();
      return true;
    }

    // 下载文件
    if (msg.action === 'download') {
      (async () => {
        try {
          const blob = new Blob([msg.content], { type: msg.mime || 'text/plain' });
          const reader = new FileReader();
          reader.onload = () => {
            browser.downloads
              .download({
                url: reader.result as string,
                filename: msg.filename,
                saveAs: true,
              })
              .then(() => sendResponse({ ok: true }))
              .catch((e: Error) => sendResponse({ ok: false, error: e.message }));
          };
          reader.onerror = () => sendResponse({ ok: false, error: '读取失败' });
          reader.readAsDataURL(blob);
        } catch (e) {
          sendResponse({ ok: false, error: (e as Error).message });
        }
      })();
      return true;
    }

    // 获取所有已标注的页面列表
    if (msg.action === 'getAllPages') {
      getAllPages().then((pages) => sendResponse({ pages }));
      return true;
    }

    // 清空所有标注 (直接操作 storage，lib/storage 无 clear-all 接口)
    if (msg.action === 'clearAll') {
      browser.storage.local.get(null).then((all) => {
        const keys = Object.keys(all).filter((k) => k.startsWith('wa:'));
        browser.storage.local.remove(keys).then(() => sendResponse({ ok: true }));
      });
      return true;
    }

    // 删除指定页面的所有标注
    if (msg.action === 'clearPage') {
      browser.storage.local.remove('wa:' + msg.url).then(() => sendResponse({ ok: true }));
      return true;
    }
  });

  console.log('[Web Annotator] Background service worker 已启动');
});
