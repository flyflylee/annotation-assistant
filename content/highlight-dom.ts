import type { Annotation } from '../lib/types';
import { unwrapMark } from '../lib/annotation';
import { findByXPath } from '../lib/xpath';

// 给 Range 应用高亮(用 mark 包裹)
export function applyHighlightToRange(range: Range, annotation: Annotation): HTMLElement | null {
  const mark = document.createElement('mark');
  mark.className = 'wa-highlight';
  mark.dataset.id = annotation.id;
  if (annotation.tag) {
    mark.dataset.tag = annotation.tag;
    mark.style.backgroundColor = annotation.color || '#ffd83d';
  } else {
    mark.classList.add('wa-underline');
  }

  try {
    range.surroundContents(mark);
    return mark;
  } catch {
    try {
      const fragment = range.extractContents();
      mark.appendChild(fragment);
      range.insertNode(mark);
      return mark;
    } catch {
      console.warn('[WA] 高亮失败');
      return null;
    }
  }
}

// 通过 XPath 还原
function restoreByXPath(ann: Annotation): HTMLElement | null {
  try {
    const startNode = findByXPath(ann.selector.startPath);
    const endNode = findByXPath(ann.selector.endPath);
    if (!startNode || !endNode) return null;
    const range = document.createRange();
    range.setStart(startNode, ann.selector.startOffset);
    range.setEnd(endNode, ann.selector.endOffset);
    const text = range.toString();
    if (text && ann.selectedText && text.indexOf(ann.selectedText.slice(0, 10)) === -1) {
      return null;
    }
    return applyHighlightToRange(range, ann);
  } catch {
    return null;
  }
}

// 通过文本搜索还原(fallback)
function restoreByText(ann: Annotation): HTMLElement | null {
  try {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.textContent || '';
      const idx = text.indexOf(ann.selectedText);
      if (idx >= 0) {
        try {
          const range = document.createRange();
          range.setStart(node, idx);
          range.setEnd(node, idx + ann.selectedText.length);
          return applyHighlightToRange(range, ann);
        } catch {
          // 跨节点,继续
        }
      }
    }
  } catch {
    // 失败
  }
  return null;
}

// 还原单条标注(XPath 优先,文本 fallback)
export function restoreAnnotation(ann: Annotation): HTMLElement | null {
  return restoreByXPath(ann) || restoreByText(ann);
}

// 闪烁(跳转定位)
export function flashHighlight(mark: HTMLElement | null, scroll = false): void {
  if (!mark) return;
  if (scroll) mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
  mark.classList.add('wa-flash');
  setTimeout(() => mark.classList.remove('wa-flash'), 1200);
}

// 更新 mark 样式(标签变更时)
export function updateMarkStyle(mark: HTMLElement, annotation: Annotation): void {
  if (annotation.tag) {
    mark.classList.remove('wa-underline');
    mark.style.backgroundColor = annotation.color || '';
    mark.dataset.tag = annotation.tag;
  } else {
    mark.classList.add('wa-underline');
    mark.style.backgroundColor = '';
    delete mark.dataset.tag;
  }
}

// 移除 mark(提升子节点 + 删除)
export function removeMark(mark: HTMLElement): void {
  unwrapMark(mark);
}
