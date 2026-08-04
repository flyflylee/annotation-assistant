/* ============================================================
 * 网页标注助手 - Content Script 主入口 (WXT entrypoint)
 * 职责:
 *  - 挂载 Shadow DOM + Preact 主机
 *  - 加载并还原本页已有标注
 *  - 选区监听(mouseup 防抖,避免拖拽闪烁 U2)
 *  - 滚动时隐藏浮层(U1)
 *  - 路由来自 background / popup 的消息
 *    (toggleSidebar / getAnnotations / flashAnnotation / quickTag /
 *     clearAllOnPage / ping)
 * ============================================================ */
import { browser } from 'wxt/browser';
import { mountHost, handleSelectTag } from '../content/host';
import { restoreAnnotation, flashHighlight } from '../content/highlight-dom';
import {
  loadAnnotations,
  annotations as annotationsStore,
  currentRange,
} from '../stores/annotations';
import { showToolbar, showSidebar, showBubble, showContextMenu, activeAnchor } from '../stores/ui';
import { showToast } from '../components/ui/Toast';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  cssInjectionMode: 'manual',
  async main() {
    // 防重复注入
    const w = window as unknown as Record<string, unknown>;
    if (w.__waInjected) return;
    w.__waInjected = true;

    // 挂载 Shadow DOM + Preact
    mountHost();

    // 加载并还原本页已有标注
    await loadAnnotations(location.href);
    for (const ann of annotationsStore.value) {
      restoreAnnotation(ann);
    }

    // 选区监听(mouseup 后检查,防抖避免拖拽闪烁 U2)
    let selectionTimer: ReturnType<typeof setTimeout> | null = null;
    document.addEventListener('mouseup', (e) => {
      // 忽略 Shadow DOM 内的点击(工具栏/气泡等)
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('#wa-host')) return;

      if (selectionTimer) clearTimeout(selectionTimer);
      selectionTimer = setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        const text = range.toString().trim();
        if (!text) {
          showToolbar.value = false;
          return;
        }
        if (text.length > 5000) {
          showToast('选区过长,请缩小范围'); // U9
          return;
        }
        currentRange.value = range;
        // 设浮层锚点:取选区起始的可见元素,positionNear 据此算工具栏位置
        const anchorEl = (range.startContainer.nodeType === Node.ELEMENT_NODE
          ? range.startContainer
          : range.startContainer.parentElement) as HTMLElement | null;
        if (anchorEl) activeAnchor.value = anchorEl;
        showToolbar.value = true;
      }, 250); // 防抖 250ms
    });

    // 滚动时隐藏浮层(U1)
    window.addEventListener(
      'scroll',
      () => {
        if (showToolbar.value || showBubble.value || showContextMenu.value) {
          showToolbar.value = false;
          showBubble.value = false;
          showContextMenu.value = false;
        }
      },
      { passive: true },
    );

    // 消息监听(background / popup → content)
    // 注: 所有响应均为同步 sendResponse,无需 return true
    browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || !msg.action) return;

      if (msg.action === 'toggleSidebar') {
        showSidebar.value = !showSidebar.value;
        sendResponse({ ok: true });
      } else if (msg.action === 'getAnnotations') {
        sendResponse({ annotations: annotationsStore.value });
      } else if (msg.action === 'flashAnnotation') {
        const mark = document.querySelector(
          `mark.wa-highlight[data-id="${msg.id}"]`,
        ) as HTMLElement | null;
        if (mark) flashHighlight(mark, true);
        sendResponse({ ok: !!mark });
      } else if (msg.action === 'quickTag') {
        const sel = window.getSelection();
        if (sel && sel.rangeCount && sel.toString().trim()) {
          currentRange.value = sel.getRangeAt(0);
          // 异步应用标签,立即返回 ok
          void handleSelectTag(msg.tag);
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false, error: '请先选中文本' });
          showToast('请先用鼠标选中文本');
        }
      } else if (msg.action === 'clearAllOnPage') {
        document.querySelectorAll('mark.wa-highlight').forEach((mark) => {
          const parent = mark.parentNode;
          if (!parent) return;
          while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
          parent.removeChild(mark);
          parent.normalize();
        });
        sendResponse({ ok: true });
      } else if (msg.action === 'ping') {
        sendResponse({ ok: true, url: location.href });
      }
    });

    console.log('[Web Annotator] 内容脚本已加载');
  },
});
