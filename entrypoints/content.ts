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
import { mountHost, handleSelectTag, handleEditComment } from '../content/host';
import { restoreAnnotation, flashHighlight } from '../content/highlight-dom';
import {
  annotations as annotationsStore,
  loadAnnotations,
  currentRange,
} from '../stores/annotations';
import {
  showToolbar, showSidebar, showBubble, showContextMenu,
  activeAnchor, activeAnnotationId, isEditing,
  cancelHideBubble, scheduleHideBubble,
} from '../stores/ui';
import { showToast } from '../components/ui/Toast';

// 根据 mark 元素查 store 里的 annotation(事件委托用)
function getAnnotationFromMark(mark: Element) {
  const id = mark.getAttribute('data-id');
  if (!id) return null;
  return annotationsStore.value.find(a => a.id === id) ?? null;
}

// 找到事件 target 所在的 mark.wa-highlight(可能在子节点)
function getMarkFromTarget(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  return target.closest('mark.wa-highlight');
}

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
        // 设浮层锚点:用 Range 本身(精确到选中的文字范围,而非整个父段落)
        activeAnchor.value = range;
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

    // 高亮事件委托(light DOM 的 mark,一个监听器覆盖所有高亮含动态还原的)
    // 旧版在每个 mark 上绑 mouseenter/mouseleave/click,还原后还要补绑;
    // 事件委托只需一个监听器,自动覆盖所有 mark。
    document.addEventListener('mouseover', (e) => {
      if (isEditing.value) return;
      const mark = getMarkFromTarget(e.target);
      if (!mark) return;
      const ann = getAnnotationFromMark(mark);
      if (!ann) return;
      cancelHideBubble();
      activeAnnotationId.value = ann.id;
      activeAnchor.value = mark as HTMLElement;
      showBubble.value = true;
    });

    document.addEventListener('mouseout', (e) => {
      if (isEditing.value) return;
      const mark = getMarkFromTarget(e.target);
      if (!mark) return;
      scheduleHideBubble(300);
    });

    document.addEventListener('click', (e) => {
      if (isEditing.value) return;
      const mark = getMarkFromTarget(e.target);
      if (!mark) return;
      const ann = getAnnotationFromMark(mark);
      if (!ann) return;
      e.preventDefault();
      e.stopPropagation();
      // 点击高亮:显示操作菜单
      showBubble.value = false;
      activeAnnotationId.value = ann.id;
      activeAnchor.value = mark as HTMLElement;
      showContextMenu.value = true;
    });

    // 浮层外部点击关闭(点在 #wa-host 容器外的 light DOM 就关闭各浮层)
    // 注:Shadow DOM 内的点击不会冒泡到 document 的 composedPath 外,
    // 用 composedPath 判断是否落在 host 内。
    document.addEventListener('mousedown', (e) => {
      const path = e.composedPath();
      const inHost = path.some(el => el === document.getElementById('wa-host'));
      if (inHost) return;  // 点在浮层内,不关闭
      // 点在高亮 mark 上也不关闭(那是交互入口,由 click 处理)
      if (getMarkFromTarget(e.target)) return;
      if (showToolbar.value) showToolbar.value = false;
      if (showBubble.value) showBubble.value = false;
      if (showContextMenu.value) showContextMenu.value = false;
    }, true);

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
        // 清 DOM + 清 store(侧边栏等 signal 驱动的 UI 跟着更新)
        document.querySelectorAll('mark.wa-highlight').forEach((mark) => {
          const parent = mark.parentNode;
          if (!parent) return;
          while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
          parent.removeChild(mark);
          parent.normalize();
        });
        annotationsStore.value = [];
        sendResponse({ ok: true });
      } else if (msg.action === 'ping') {
        sendResponse({ ok: true, url: location.href });
      }
    });

    console.log('[Web Annotator] 内容脚本已加载');
  },
});
