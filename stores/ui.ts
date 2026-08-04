import { signal } from '@preact/signals';

// 各浮层的挂载状态
export const showToolbar = signal(false);
export const showBubble = signal(false);
export const showContextMenu = signal(false);
export const showTagSelector = signal(false);
export const showSidebar = signal(false);
export const showCommentEditor = signal(false);

// 当前操作的标注 id(气泡/菜单/编辑器都指向它)
export const activeAnnotationId = signal<string | null>(null);

// 是否正在编辑评论(屏蔽悬浮/点击)
export const isEditing = signal(false);

// 当前触发锚点(用于定位浮层)
// 选区场景存 Range(精确到选中的文字范围),点高亮场景存 mark 元素
export const activeAnchor = signal<Range | HTMLElement | null>(null);

// 气泡延迟隐藏定时器(事件委托和 Bubble 组件共享,鼠标移入气泡时取消)
let bubbleHideTimer: ReturnType<typeof setTimeout> | null = null;
export function cancelHideBubble(): void {
  if (bubbleHideTimer) { clearTimeout(bubbleHideTimer); bubbleHideTimer = null; }
}
export function scheduleHideBubble(delay = 300): void {
  cancelHideBubble();
  bubbleHideTimer = setTimeout(() => { showBubble.value = false; bubbleHideTimer = null; }, delay);
}

// 重置(测试用)
export function __resetUiStore(): void {
  showToolbar.value = false;
  showBubble.value = false;
  showContextMenu.value = false;
  showTagSelector.value = false;
  showSidebar.value = false;
  showCommentEditor.value = false;
  activeAnnotationId.value = null;
  isEditing.value = false;
  activeAnchor.value = null;
}
