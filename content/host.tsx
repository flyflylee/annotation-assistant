import { render } from 'preact';
import { signal, effect } from '@preact/signals';
import { Toolbar } from '../components/Toolbar';
import { CommentEditor } from '../components/CommentEditor';
import { Bubble } from '../components/Bubble';
import { ContextMenu } from '../components/ContextMenu';
import { TagSelector } from '../components/TagSelector';
import { Sidebar } from '../components/Sidebar';
import { ToastContainer, showToast } from '../components/ui/Toast';
import { positionNear } from '../lib/geometry';
import { TAGS, type Annotation, type TagKey } from '../lib/types';
import { createAnnotation } from '../lib/annotation';
import { getXPath } from '../lib/xpath';
import {
  annotations as annotationsStore, addAnnotation, patchAnnotation,
  removeAnnotation, currentRange,
} from '../stores/annotations';
import {
  showToolbar, showBubble, showContextMenu, showTagSelector,
  showSidebar, showCommentEditor, activeAnnotationId, activeAnchor, isEditing,
} from '../stores/ui';
import {
  applyHighlightToRange, flashHighlight, updateMarkStyle, removeMark,
} from './highlight-dom';

// CSS inline 导入(WXT/Vite `?inline` query,返回 CSS 源码字符串注入 Shadow DOM)
import resetCss from '../styles/reset.css?inline';
import tokensCss from '../styles/tokens.css?inline';
import contentCss from './content.css?inline';

// Shadow DOM 容器
let shadowRoot: ShadowRoot | null = null;
let hostEl: HTMLElement | null = null;

// 浮层定位 signal(跟随 anchor)
const overlayLeft = signal(0);
const overlayTop = signal(0);

// 新建评论的临时态:未入库前不进 store,保存时才 addAnnotation
let pendingComment: { ann: Annotation; mark: HTMLElement | null } | null = null;

// 当前操作的 annotation(优先 store,回退 pendingComment——后者未入库但需编辑)
function getActiveAnnotation(): Annotation | undefined {
  const id = activeAnnotationId.value;
  if (!id) return undefined;
  return annotationsStore.value.find(a => a.id === id)
    ?? (pendingComment?.ann.id === id ? pendingComment.ann : undefined);
}

// 初始化 Shadow DOM + 挂载 Preact(幂等)
export function mountHost(): void {
  if (shadowRoot) return;
  hostEl = document.createElement('div');
  hostEl.id = 'wa-host';
  hostEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
  document.body.appendChild(hostEl);
  shadowRoot = hostEl.attachShadow({ mode: 'open' });

  // 注入样式到 Shadow DOM(reset + tokens + 浮层 UI 样式)
  const style = document.createElement('style');
  style.textContent = resetCss + '\n' + tokensCss + '\n' + contentCss;
  shadowRoot.appendChild(style);

  // contentCss 里 mark.wa-highlight 相关样式也要注入 light DOM(document.head),
  // 因为 <mark> 高亮元素在宿主页(light DOM),Shadow DOM 样式不穿透到外部。
  // 不注入的话 mark 会用浏览器默认 <mark> 样式(纯黄背景、无下划线)。
  const lightStyle = document.createElement('style');
  lightStyle.id = 'wa-light-styles';
  if (!document.getElementById('wa-light-styles')) {
    lightStyle.textContent = contentCss;
    document.head.appendChild(lightStyle);
  }

  // 挂载 Preact 树
  render(<App />, shadowRoot);

  // 监听信号变化重新定位浮层
  setupOverlayPositioning();
}

// 浮层定位:监听 anchor/各 show signal 变化,更新 overlayLeft/overlayTop
function setupOverlayPositioning(): void {
  effect(() => {
    const anchor = activeAnchor.value;
    void showToolbar.value;
    void showBubble.value;
    void showContextMenu.value;
    void showCommentEditor.value;
    void showTagSelector.value;
    if (!anchor || !shadowRoot) return;
    const anchorRect = anchor instanceof Range ? anchor.getBoundingClientRect() : anchor.getBoundingClientRect();
    if (!anchorRect) return;
    // 等下一帧布局完成后再测浮层尺寸,否则 firstElementChild 可能还没渲染/布局
    requestAnimationFrame(() => {
      const overlayEl = shadowRoot!.querySelector('.wa-overlay') as HTMLElement | null;
      const floaterEl = overlayEl?.firstElementChild as HTMLElement | null;
      if (overlayEl && floaterEl) {
        const pos = positionNear(anchorRect, floaterEl, { offsetY: 8, align: 'center' });
        overlayLeft.value = pos.left;
        overlayTop.value = pos.top;
      }
    });
  });
}

function App() {
  const activeAnn = getActiveAnnotation();

  return (
    <div class="wa-root">
      <div
        class="wa-overlay"
        style={{ left: overlayLeft.value + 'px', top: overlayTop.value + 'px' }}
      >
        {showToolbar.value && (
          <Toolbar onSelectTag={handleSelectTag} onStartComment={handleStartComment} />
        )}
        {showCommentEditor.value && activeAnn && (
          <CommentEditor
            initialNote={activeAnn.note}
            hasTag={!!activeAnn.tag}
            onSave={(note) => handleSaveComment(activeAnn, note)}
            onCancel={handleCancelComment}
            onDelete={() => handleDeleteAnnotation(activeAnn)}
          />
        )}
        {showBubble.value && activeAnn && (
          <Bubble annotation={activeAnn} onEdit={() => handleEditComment(activeAnn)} />
        )}
        {showContextMenu.value && activeAnn && (
          <ContextMenu
            annotation={activeAnn}
            onEdit={() => handleEditComment(activeAnn)}
            onChangeTag={() => handleChangeTag(activeAnn)}
            onCopy={() => handleCopy(activeAnn)}
            onRemoveTag={() => handleRemoveTag(activeAnn)}
            onRemoveNote={() => handleRemoveNote(activeAnn)}
            onDelete={() => handleDeleteAnnotation(activeAnn)}
          />
        )}
        {showTagSelector.value && activeAnn && (
          <TagSelector
            currentTag={activeAnn.tag}
            onSelect={(tag) => handleApplyTag(activeAnn, tag)}
            onRemove={() => handleRemoveTag(activeAnn)}
          />
        )}
      </div>
      {showSidebar.value && (
        <Sidebar
          annotations={annotationsStore.value}
          onClose={() => { showSidebar.value = false; }}
          onJump={handleJumpToAnnotation}
        />
      )}
      <ToastContainer />
    </div>
  );
}

// === 事件处理(导出供 E3 消息路由复用)===

// 点击标签:基于当前选区创建带标签标注
export async function handleSelectTag(tag: TagKey): Promise<void> {
  const range = currentRange.value;
  if (!range) return;
  const selectedText = range.toString().trim();
  if (!selectedText) return;

  const ann = createAnnotation({
    tag,
    selectedText,
    url: location.href,
    domain: location.hostname,
    title: document.title,
    selector: {
      startPath: getXPath(range.startContainer),
      startOffset: range.startOffset,
      endPath: getXPath(range.endContainer),
      endOffset: range.endOffset,
    },
  });

  const mark = applyHighlightToRange(range, ann);
  if (mark) flashHighlight(mark);

  await addAnnotation(ann);
  window.getSelection()?.removeAllRanges();
  currentRange.value = null;
  showToolbar.value = false;
  showToast('已添加' + TAGS[tag].name + '标注');
}

// 写评论:基于当前选区创建无标签标注,并打开评论编辑器
export async function handleStartComment(): Promise<void> {
  const range = currentRange.value;
  if (!range) return;
  const selectedText = range.toString().trim();
  if (!selectedText) return;

  const ann = createAnnotation({
    tag: null,
    selectedText,
    url: location.href,
    domain: location.hostname,
    title: document.title,
    selector: {
      startPath: getXPath(range.startContainer),
      startOffset: range.startOffset,
      endPath: getXPath(range.endContainer),
      endOffset: range.endOffset,
    },
  });

  // 先只画下划线,不入库;保存时才 addAnnotation
  const mark = applyHighlightToRange(range, ann);
  pendingComment = { ann, mark };
  window.getSelection()?.removeAllRanges();
  currentRange.value = null;
  showToolbar.value = false;

  activeAnnotationId.value = ann.id;
  if (mark) activeAnchor.value = mark;
  showCommentEditor.value = true;
  isEditing.value = true;
}

// 保存评论(新建则入库,编辑则更新)
export async function handleSaveComment(ann: Annotation, note: string): Promise<void> {
  if (pendingComment && pendingComment.ann.id === ann.id) {
    // 新建:首次入库
    const toSave = { ...ann, note };
    await addAnnotation(toSave);
    pendingComment = null;
  } else {
    // 编辑已有
    await patchAnnotation(ann.id, { note });
  }
  showCommentEditor.value = false;
  isEditing.value = false;
  showToast('评论已保存');
}

// 取消评论:新建则移除临时下划线(未入库故无需删 store);编辑则无副作用
export function handleCancelComment(): void {
  if (pendingComment && pendingComment.mark) {
    removeMark(pendingComment.mark);
    pendingComment = null;
  }
  showCommentEditor.value = false;
  isEditing.value = false;
}

// 编辑已有评论:关闭其它浮层,以该标注为 active 打开编辑器
export function handleEditComment(ann: Annotation): void {
  showBubble.value = false;
  showContextMenu.value = false;
  activeAnnotationId.value = ann.id;
  const mark = document.querySelector(`mark.wa-highlight[data-id="${ann.id}"]`) as HTMLElement | null;
  if (mark) activeAnchor.value = mark;
  showCommentEditor.value = true;
  isEditing.value = true;
}

// 修改/添加标签:关闭菜单,打开标签选择器
export function handleChangeTag(ann: Annotation): void {
  showContextMenu.value = false;
  activeAnnotationId.value = ann.id;
  showTagSelector.value = true;
}

// 应用标签
export async function handleApplyTag(ann: Annotation, tag: TagKey): Promise<void> {
  await patchAnnotation(ann.id, { tag, color: TAGS[tag].color, style: 'highlight' });
  const mark = document.querySelector(`mark.wa-highlight[data-id="${ann.id}"]`) as HTMLElement | null;
  if (mark) {
    const updated = annotationsStore.value.find(a => a.id === ann.id);
    if (updated) updateMarkStyle(mark, updated);
  }
  showTagSelector.value = false;
  showToast('已设为' + TAGS[tag].name);
}

// 移除标签:有评论则保留为下划线,无评论则整条删除
export async function handleRemoveTag(ann: Annotation): Promise<void> {
  if (ann.note) {
    await patchAnnotation(ann.id, { tag: null, color: null, style: 'underline' });
    const mark = document.querySelector(`mark.wa-highlight[data-id="${ann.id}"]`) as HTMLElement | null;
    if (mark) {
      const updated = annotationsStore.value.find(a => a.id === ann.id);
      if (updated) updateMarkStyle(mark, updated);
    }
    showContextMenu.value = false;
    showToast('已删除标注,评论保留');
  } else {
    await handleDeleteAnnotation(ann);
  }
}

// 移除评论:有标签则保留为标注,无标签则整条删除
export async function handleRemoveNote(ann: Annotation): Promise<void> {
  if (ann.tag) {
    await patchAnnotation(ann.id, { note: '' });
    showContextMenu.value = false;
    showToast('已删除评论,标注保留');
  } else {
    await handleDeleteAnnotation(ann);
  }
}

// 删除整条标注(mark 解包 + store 移除)
export async function handleDeleteAnnotation(ann: Annotation): Promise<void> {
  // pending(新建未入库)态:只移除临时 mark,不删 store
  if (pendingComment && pendingComment.ann.id === ann.id) {
    if (pendingComment.mark) removeMark(pendingComment.mark);
    pendingComment = null;
  } else {
    const mark = document.querySelector(`mark.wa-highlight[data-id="${ann.id}"]`) as HTMLElement | null;
    if (mark) removeMark(mark);
    await removeAnnotation(ann.id);
  }
  showContextMenu.value = false;
  showCommentEditor.value = false;
  showTagSelector.value = false;
  isEditing.value = false;
  showToast('已删除');
}

// 复制选中文本
export function handleCopy(ann: Annotation): void {
  navigator.clipboard.writeText(ann.selectedText).then(() => showToast('已复制到剪贴板'));
  showContextMenu.value = false;
}

// 跳转到标注(滚动 + 闪烁)
export function handleJumpToAnnotation(id: string): void {
  const mark = document.querySelector(`mark.wa-highlight[data-id="${id}"]`) as HTMLElement | null;
  if (mark) flashHighlight(mark, true);
  else showToast('找不到该标注位置');
}
