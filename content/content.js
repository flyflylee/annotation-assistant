/* ============================================================
 * 网页标注助手 - Content Script
 * 功能：文本选中 → 浮动工具栏 → 高亮 + 标签 + 评论
 *       高亮还原、悬停气泡、编辑/删除菜单、侧边栏列表
 * ============================================================ */
(function () {
  'use strict';

  // 防止重复注入
  if (window.__waInjected) return;
  window.__waInjected = true;

  // ============================================================
  // 1. 配置
  // ============================================================
  const TAGS = {
    important: { name: '重点', color: '#ffd83d', icon: '★' },
    question:  { name: '疑问', color: '#ff9eb5', icon: '?' },
    quote:     { name: '引用', color: '#a8d8ff', icon: '❝' },
    todo:      { name: '待办', color: '#b8e986', icon: '✓' },
    custom:    { name: '自定义', color: '#d4b8ff', icon: '✦' }
  };

  const STORAGE_PREFIX = 'wa:';
  const MAX_NOTE_LEN = 500;

  // ============================================================
  // 2. 工具函数
  // ============================================================

  // 生成唯一 ID
  function genId() {
    return 'wa_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  // 获取当前页存储 key
  function storageKey(url) {
    return STORAGE_PREFIX + (url || location.href);
  }

  // 计算元素的 XPath 路径（用于刷新后还原高亮位置）
  function getXPath(element) {
    if (element.nodeType === Node.TEXT_NODE) {
      return getXPath(element.parentNode) + '/text()';
    }
    if (element.id) {
      return '//*[@id="' + element.id + '"]';
    }
    if (element === document.body) {
      return '/html/body';
    }
    let index = 1;
    let sibling = element.previousElementSibling;
    while (sibling) {
      if (sibling.tagName === element.tagName) index++;
      sibling = sibling.previousElementSibling;
    }
    const parentPath = getXPath(element.parentNode);
    return parentPath + '/' + element.tagName.toLowerCase() + '[' + index + ']';
  }

  // 通过 XPath 查找元素
  function findByXPath(path) {
    try {
      return document.evaluate(path, document, null,
        XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
    } catch (e) {
      return null;
    }
  }

  // Toast 提示
  function showToast(msg) {
    const old = document.querySelector('.wa-toast');
    if (old) old.remove();
    const toast = document.createElement('div');
    toast.className = 'wa-toast';
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 1800);
  }

  // 格式化时间
  function formatTime(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
           ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  // ============================================================
  // 3. 存储读写
  // ============================================================

  function getAnnotations(url) {
    return new Promise((resolve) => {
      const key = storageKey(url);
      chrome.storage.local.get([key], (result) => {
        resolve(result[key] || []);
      });
    });
  }

  function setAnnotations(url, list) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [storageKey(url)]: list }, resolve);
    });
  }

  async function saveAnnotation(annotation) {
    const list = await getAnnotations(annotation.url);
    list.push(annotation);
    await setAnnotations(annotation.url, list);
    return annotation;
  }

  async function updateAnnotation(url, id, updates) {
    const list = await getAnnotations(url);
    const idx = list.findIndex(a => a.id === id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...updates, updatedAt: Date.now() };
      await setAnnotations(url, list);
      return list[idx];
    }
    return null;
  }

  async function deleteAnnotation(url, id) {
    const list = await getAnnotations(url);
    const filtered = list.filter(a => a.id !== id);
    await setAnnotations(url, filtered);
    return filtered;
  }

  // ============================================================
  // 4. 高亮应用与还原
  // ============================================================

  // 给一个 Range 应用高亮（用 mark 包裹）
  function applyHighlightToRange(range, annotation) {
    const mark = document.createElement('mark');
    mark.className = 'wa-highlight';
    mark.dataset.id = annotation.id;
    // 根据 tag 是否存在决定样式（不依赖 style 字段，避免数据不同步）
    if (annotation.tag) {
      mark.dataset.tag = annotation.tag;
      mark.style.backgroundColor = annotation.color || '#ffd83d';
    } else {
      mark.classList.add('wa-underline');
    }

    try {
      range.surroundContents(mark);
      return mark;
    } catch (e) {
      // surroundContents 在跨节点时会失败，改用 extractContents + insertNode
      try {
        const fragment = range.extractContents();
        mark.appendChild(fragment);
        range.insertNode(mark);
        return mark;
      } catch (e2) {
        console.warn('[WA] 高亮失败:', e2);
        return null;
      }
    }
  }

  // 页面加载时还原所有高亮
  async function restoreHighlights() {
    const annotations = await getAnnotations(location.href);
    annotations.forEach((ann) => {
      try {
        // 先尝试 XPath 定位
        let mark = restoreByXPath(ann);
        // XPath 失败则用文本搜索 fallback
        if (!mark) {
          mark = restoreByText(ann);
        }
        // 还原成功后绑定事件
        if (mark) {
          bindMarkEvents(mark, ann);
        }
      } catch (e) {
        console.warn('[WA] 还原标注失败:', ann.id, e);
      }
    });
  }

  // 通过 XPath 还原
  function restoreByXPath(ann) {
    try {
      const startNode = findByXPath(ann.selector.startPath);
      const endNode = findByXPath(ann.selector.endPath);
      if (!startNode || !endNode) return null;

      const range = document.createRange();
      range.setStart(startNode, ann.selector.startOffset);
      range.setEnd(endNode, ann.selector.endOffset);

      // 校验选中文本是否匹配
      const text = range.toString();
      if (text && ann.selectedText &&
          text.indexOf(ann.selectedText.slice(0, 10)) === -1) {
        return null;
      }

      return applyHighlightToRange(range, ann);
    } catch (e) {
      return null;
    }
  }

  // 通过文本搜索还原（XPath 失败时的 fallback）
  function restoreByText(ann) {
    try {
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        null
      );

      while (walker.nextNode()) {
        const node = walker.currentNode;
        const text = node.textContent;
        const idx = text.indexOf(ann.selectedText);
        if (idx >= 0) {
          try {
            const range = document.createRange();
            range.setStart(node, idx);
            range.setEnd(node, idx + ann.selectedText.length);
            return applyHighlightToRange(range, ann);
          } catch (e) {
            // 跨节点，继续搜索
          }
        }
      }
    } catch (e) {
      // 搜索失败
    }
    return null;
  }

  // 闪烁高亮（用于跳转定位）
  function flashHighlight(mark, scroll) {
    if (!mark) return;
    // 只有侧边栏跳转时才滚动，标注后不滚动
    if (scroll) {
      mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    mark.classList.add('wa-flash');
    setTimeout(() => mark.classList.remove('wa-flash'), 1200);
  }

  // ============================================================
  // 5. 浮动工具栏
  // ============================================================
  let currentToolbar = null;
  let currentRange = null;

  function showToolbar(range) {
    hideToolbar();
    currentRange = range;

    const toolbar = document.createElement('div');
    toolbar.className = 'wa-toolbar';

    // 标签按钮行（点标签 = 高亮标注，立即完成）
    const tagsRow = document.createElement('div');
    tagsRow.className = 'wa-toolbar-tags';
    Object.entries(TAGS).forEach(([key, tag]) => {
      const btn = document.createElement('button');
      btn.className = 'wa-tag-btn';
      btn.dataset.tag = key;
      btn.innerHTML = '<span class="wa-tag-dot" style="background:' + tag.color + '"></span>' + tag.name;
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        createAnnotation(key);
      });
      tagsRow.appendChild(btn);
    });
    toolbar.appendChild(tagsRow);

    // 写评论按钮（独立操作：加下划线 + 弹出 textarea）
    const commentBtn = document.createElement('button');
    commentBtn.className = 'wa-btn wa-btn-comment wa-btn-block';
    commentBtn.textContent = '💬 写评论';
    commentBtn.addEventListener('mousedown', (e) => e.preventDefault());
    commentBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      startComment();
    });
    toolbar.appendChild(commentBtn);

    document.body.appendChild(toolbar);
    currentToolbar = toolbar;

    // 定位工具栏到选区下方
    positionToolbar(toolbar, range);

    // 点击工具栏外部关闭
    setTimeout(() => {
      document.addEventListener('mousedown', onOutsideClick, true);
    }, 0);
  }

  function positionToolbar(toolbar, range) {
    const rect = range.getBoundingClientRect();
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const tbRect = toolbar.getBoundingClientRect();

    let left = rect.left + scrollX + (rect.width / 2) - (tbRect.width / 2);
    let top = rect.bottom + scrollY + 8;

    // 边界处理
    const maxLeft = window.innerWidth + scrollX - tbRect.width - 8;
    if (left < scrollX + 8) left = scrollX + 8;
    if (left > maxLeft) left = maxLeft;

    // 如果下方放不下，放上方
    if (top + tbRect.height > window.innerHeight + scrollY - 8) {
      top = rect.top + scrollY - tbRect.height - 8;
    }

    toolbar.style.left = left + 'px';
    toolbar.style.top = top + 'px';
  }

  function hideToolbar() {
    if (currentToolbar) {
      currentToolbar.remove();
      currentToolbar = null;
    }
    currentRange = null;
    document.removeEventListener('mousedown', onOutsideClick, true);
  }

  function onOutsideClick(e) {
    if (currentToolbar && !currentToolbar.contains(e.target)) {
      hideToolbar();
    }
  }

  // 创建标注
  async function createAnnotation(tag, note) {
    if (!currentRange) return;
    const range = currentRange;
    const selectedText = range.toString().trim();
    if (!selectedText) {
      hideToolbar();
      return;
    }

    const hasTag = !!tag;
    const tagConfig = hasTag ? (TAGS[tag] || TAGS.important) : null;
    const now = Date.now();

    const annotation = {
      id: genId(),
      url: location.href,
      domain: location.hostname,
      title: document.title,
      selectedText: selectedText,
      note: note || '',
      tag: hasTag ? tag : null,
      color: hasTag ? tagConfig.color : null,
      style: hasTag ? 'highlight' : 'underline',
      createdAt: now,
      updatedAt: now,
      selector: {
        startPath: getXPath(range.startContainer),
        startOffset: range.startOffset,
        endPath: getXPath(range.endContainer),
        endOffset: range.endOffset
      }
    };

    // 应用高亮/下划线
    const mark = applyHighlightToRange(range, annotation);
    if (mark) {
      bindMarkEvents(mark, annotation);
      flashHighlight(mark);
    }

    // 保存
    await saveAnnotation(annotation);

    // 清除选区，关闭工具栏
    window.getSelection().removeAllRanges();
    hideToolbar();

    showToast(hasTag ? '已添加 ' + tagConfig.name + ' 标注' : '已添加评论');
  }

  // ============================================================
  // 5b. 评论流程：选中文本 → 加下划线 → 出现 textarea
  // ============================================================

  async function startComment() {
    if (!currentRange) return;
    const range = currentRange;
    const selectedText = range.toString().trim();
    if (!selectedText) {
      hideToolbar();
      return;
    }

    const now = Date.now();
    const annotation = {
      id: genId(),
      url: location.href,
      domain: location.hostname,
      title: document.title,
      selectedText: selectedText,
      note: '',
      tag: null,
      color: null,
      style: 'underline',
      createdAt: now,
      updatedAt: now,
      selector: {
        startPath: getXPath(range.startContainer),
        startOffset: range.startOffset,
        endPath: getXPath(range.endContainer),
        endOffset: range.endOffset
      }
    };

    // 给选中文本加下划线（临时，取消则移除）
    const mark = applyHighlightToRange(range, annotation);
    if (mark) {
      bindMarkEvents(mark, annotation);
    }

    // 清除选区，关闭工具栏
    window.getSelection().removeAllRanges();
    hideToolbar();

    // 在下划线附近显示评论输入框（标记为新建，未保存）
    if (mark) {
      showCommentEditor(annotation, mark, true);
    }
  }

  // 评论输入框（创建评论 / 编辑评论共用）
  function showCommentEditor(annotation, mark, isNew) {
    hideToolbar();
    hideBubble();
    hideContextMenu();
    isEditing = true;  // 屏蔽标注的悬浮和点击

    const toolbar = document.createElement('div');
    toolbar.className = 'wa-toolbar wa-comment-editor';

    const noteArea = document.createElement('div');
    noteArea.className = 'wa-toolbar-note';
    noteArea.style.borderTop = 'none';
    noteArea.style.paddingTop = '0';

    const textarea = document.createElement('textarea');
    textarea.className = 'wa-note-input';
    textarea.value = annotation.note || '';
    textarea.placeholder = '输入评论...';
    textarea.maxLength = MAX_NOTE_LEN;
    noteArea.appendChild(textarea);

    const actions = document.createElement('div');
    actions.className = 'wa-note-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'wa-btn';
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('mousedown', (e) => e.preventDefault());
    cancelBtn.addEventListener('click', () => {
      // 新建取消：移除临时下划线
      if (isNew && mark && mark.parentNode) {
        const parent = mark.parentNode;
        while (mark.firstChild) {
          parent.insertBefore(mark.firstChild, mark);
        }
        parent.removeChild(mark);
        parent.normalize();
      }
      toolbar.remove();
      isEditing = false;
    });
    actions.appendChild(cancelBtn);

    const saveBtn = document.createElement('button');
    saveBtn.className = 'wa-btn wa-btn-primary';
    saveBtn.textContent = '保存';
    saveBtn.addEventListener('mousedown', (e) => e.preventDefault());
    saveBtn.addEventListener('click', async () => {
      const note = textarea.value;
      // 无评论且无标注：移除
      if (!note && !annotation.tag) {
        if (isNew) {
          // 新建未保存，直接移除 DOM
          if (mark && mark.parentNode) {
            const parent = mark.parentNode;
            while (mark.firstChild) {
              parent.insertBefore(mark.firstChild, mark);
            }
            parent.removeChild(mark);
            parent.normalize();
          }
        } else {
          await removeAnnotation(annotation, mark);
        }
        toolbar.remove();
        isEditing = false;
        showToast('已删除');
        return;
      }
      if (isNew) {
        // 新建：保存到存储
        annotation.note = note;
        annotation.updatedAt = Date.now();
        await saveAnnotation(annotation);
      } else {
        // 编辑：更新存储
        await updateAnnotation(annotation.url, annotation.id, {
          note: note,
          updatedAt: Date.now()
        });
        annotation.note = note;
        annotation.updatedAt = Date.now();
      }
      toolbar.remove();
      isEditing = false;
      showToast('评论已保存');
    });
    actions.appendChild(saveBtn);

    noteArea.appendChild(actions);
    toolbar.appendChild(noteArea);
    document.body.appendChild(toolbar);

    // 定位到 mark 附近
    const rect = mark.getBoundingClientRect();
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    toolbar.style.left = (rect.left + scrollX) + 'px';
    toolbar.style.top = (rect.bottom + scrollY + 8) + 'px';

    // 聚焦 textarea
    setTimeout(() => textarea.focus(), 50);

    // 点击外部关闭（点击标注时不关闭，避免误触菜单）
    setTimeout(() => {
      const handler = (e) => {
        // 点击标注时不关闭评论框，避免触发标注的交互
        if (e.target.closest && e.target.closest('mark.wa-highlight')) {
          return;
        }
        if (!toolbar.contains(e.target)) {
          toolbar.remove();
          isEditing = false;
          document.removeEventListener('mousedown', handler, true);
        }
      };
      document.addEventListener('mousedown', handler, true);
    }, 0);
  }

  // ============================================================
  // 6. 高亮元素事件绑定
  // ============================================================

  let bubbleHideTimer = null;
  let isEditing = false;  // 正在编辑评论时，屏蔽标注的悬浮和点击

  function bindMarkEvents(mark, annotation) {
    // 悬停显示气泡
    mark.addEventListener('mouseenter', () => {
      if (isEditing) return;  // 正在编辑时不响应
      if (bubbleHideTimer) {
        clearTimeout(bubbleHideTimer);
        bubbleHideTimer = null;
      }
      showBubble(annotation, mark);
    });
    mark.addEventListener('mouseleave', () => {
      if (isEditing) return;
      // 延时隐藏，给鼠标时间移到气泡上
      bubbleHideTimer = setTimeout(() => {
        hideBubble();
        bubbleHideTimer = null;
      }, 300);
    });
    // 点击显示编辑/删除菜单
    mark.addEventListener('click', (e) => {
      if (isEditing) return;  // 正在编辑时不响应
      e.stopPropagation();
      e.preventDefault();
      showContextMenu(annotation, mark);
    });
  }

  // ============================================================
  // 7. 评论气泡
  // ============================================================
  let currentBubble = null;

  function showBubble(annotation, mark) {
    hideBubble();
    const bubble = document.createElement('div');
    bubble.className = 'wa-bubble';

    // 标签（如果有）
    if (annotation.tag) {
      const tagConfig = TAGS[annotation.tag] || TAGS.important;
      const tagEl = document.createElement('span');
      tagEl.className = 'wa-bubble-tag';
      tagEl.style.background = annotation.color;
      tagEl.style.color = '#1f2937';
      tagEl.textContent = tagConfig.icon + ' ' + tagConfig.name;
      bubble.appendChild(tagEl);
    }

    // 评论内容
    if (annotation.note) {
      const noteEl = document.createElement('div');
      noteEl.className = 'wa-bubble-note';
      noteEl.textContent = annotation.note;
      bubble.appendChild(noteEl);
    } else {
      const empty = document.createElement('div');
      empty.className = 'wa-bubble-empty';
      empty.textContent = '无评论';
      bubble.appendChild(empty);
    }

    // 底部：时间 + 编辑按钮
    const footer = document.createElement('div');
    footer.className = 'wa-bubble-footer';

    const time = document.createElement('span');
    time.className = 'wa-bubble-time';
    time.textContent = formatTime(annotation.createdAt);
    footer.appendChild(time);

    const editBtn = document.createElement('button');
    editBtn.className = 'wa-bubble-edit';
    editBtn.textContent = '✎ 编辑评论';
    editBtn.addEventListener('mousedown', (e) => e.preventDefault());
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      hideBubble();
      showCommentEditor(annotation, mark);
    });
    footer.appendChild(editBtn);

    bubble.appendChild(footer);

    // 鼠标移到气泡上取消隐藏，移出气泡则隐藏
    bubble.addEventListener('mouseenter', () => {
      if (bubbleHideTimer) {
        clearTimeout(bubbleHideTimer);
        bubbleHideTimer = null;
      }
    });
    bubble.addEventListener('mouseleave', () => {
      hideBubble();
    });

    document.body.appendChild(bubble);
    currentBubble = bubble;

    // 定位
    const rect = mark.getBoundingClientRect();
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const bRect = bubble.getBoundingClientRect();
    let left = rect.left + scrollX;
    let top = rect.bottom + scrollY + 6;
    if (left + bRect.width > window.innerWidth + scrollX - 8) {
      left = window.innerWidth + scrollX - bRect.width - 8;
    }
    bubble.style.left = left + 'px';
    bubble.style.top = top + 'px';
  }

  function hideBubble() {
    if (currentBubble) {
      currentBubble.remove();
      currentBubble = null;
    }
  }

  // ============================================================
  // 8. 上下文菜单（编辑/删除）
  // ============================================================
  let currentMenu = null;

  function showContextMenu(annotation, mark) {
    hideContextMenu();
    hideBubble();
    hideToolbar();

    const menu = document.createElement('div');
    menu.className = 'wa-context-menu';
    const hasTag = !!annotation.tag;
    const hasNote = !!annotation.note;

    // 编辑/添加评论
    const editBtn = document.createElement('button');
    editBtn.className = 'wa-menu-item';
    editBtn.textContent = hasNote ? '✎ 编辑评论' : '✎ 添加评论';
    editBtn.addEventListener('mousedown', (e) => e.preventDefault());
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideContextMenu();
      showCommentEditor(annotation, mark);
    });
    menu.appendChild(editBtn);

    // 添加/修改标签
    const tagBtn = document.createElement('button');
    tagBtn.className = 'wa-menu-item';
    tagBtn.textContent = hasTag ? '🏷 修改标签' : '🏷 添加标签';
    tagBtn.addEventListener('mousedown', (e) => e.preventDefault());
    tagBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideContextMenu();
      showTagSelector(annotation, mark);
    });
    menu.appendChild(tagBtn);

    // 复制文本
    const copyBtn = document.createElement('button');
    copyBtn.className = 'wa-menu-item';
    copyBtn.textContent = '⧉ 复制文本';
    copyBtn.addEventListener('mousedown', (e) => e.preventDefault());
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideContextMenu();
      navigator.clipboard.writeText(annotation.selectedText).then(() => {
        showToast('已复制到剪贴板');
      });
    });
    menu.appendChild(copyBtn);

    // 删除标注（只有有标注时才显示，只删标注不删评论）
    if (hasTag) {
      const delTagBtn = document.createElement('button');
      delTagBtn.className = 'wa-menu-item wa-menu-danger';
      delTagBtn.textContent = '🗑 删除标注';
      delTagBtn.addEventListener('mousedown', (e) => e.preventDefault());
      delTagBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await removeTag(annotation, mark);
        hideContextMenu();
      });
      menu.appendChild(delTagBtn);
    }

    // 删除评论（只有有评论时才显示，只删评论不删标注）
    if (hasNote) {
      const delNoteBtn = document.createElement('button');
      delNoteBtn.className = 'wa-menu-item wa-menu-danger';
      delNoteBtn.textContent = '🗑 删除评论';
      delNoteBtn.addEventListener('mousedown', (e) => e.preventDefault());
      delNoteBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await removeNote(annotation, mark);
        hideContextMenu();
      });
      menu.appendChild(delNoteBtn);
    }

    document.body.appendChild(menu);
    currentMenu = menu;

    // 定位
    const rect = mark.getBoundingClientRect();
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const mRect = menu.getBoundingClientRect();
    let left = rect.left + scrollX;
    let top = rect.bottom + scrollY + 4;
    if (left + mRect.width > window.innerWidth + scrollX - 8) {
      left = window.innerWidth + scrollX - mRect.width - 8;
    }
    if (top + mRect.height > window.innerHeight + scrollY - 8) {
      top = rect.top + scrollY - mRect.height - 4;
    }
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';

    // 点击外部关闭
    setTimeout(() => {
      document.addEventListener('mousedown', onMenuOutside, true);
    }, 0);
  }

  // 标签选择器（给评论添加标签 / 给标注换标签）
  function showTagSelector(annotation, mark) {
    hideContextMenu();
    hideBubble();

    const menu = document.createElement('div');
    menu.className = 'wa-context-menu wa-tag-selector';

    Object.entries(TAGS).forEach(([key, tag]) => {
      const btn = document.createElement('button');
      btn.className = 'wa-menu-item wa-tag-option';
      btn.innerHTML = '<span class="wa-tag-dot" style="background:' + tag.color + '"></span>' + tag.name;
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        updateAnnotationTag(annotation, mark, key);
        menu.remove();
      });
      menu.appendChild(btn);
    });

    // 已有标签时，提供"移除标签"选项（标注转评论）
    if (annotation.tag) {
      const removeBtn = document.createElement('button');
      removeBtn.className = 'wa-menu-item wa-menu-danger';
      removeBtn.textContent = '✕ 移除标签';
      removeBtn.addEventListener('mousedown', (e) => e.preventDefault());
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        updateAnnotationTag(annotation, mark, null);
        menu.remove();
      });
      menu.appendChild(removeBtn);
    }

    document.body.appendChild(menu);

    // 定位
    const rect = mark.getBoundingClientRect();
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    menu.style.left = (rect.left + scrollX) + 'px';
    menu.style.top = (rect.bottom + scrollY + 4) + 'px';

    // 点击外部关闭
    setTimeout(() => {
      const handler = (e) => {
        if (!menu.contains(e.target)) {
          menu.remove();
          document.removeEventListener('mousedown', handler, true);
        }
      };
      document.addEventListener('mousedown', handler, true);
    }, 0);
  }

  // 更新标注的标签（评论↔标注互转）
  async function updateAnnotationTag(annotation, mark, tag) {
    const hasTag = !!tag;
    const tagConfig = hasTag ? (TAGS[tag] || TAGS.important) : null;

    // 更新存储（只改 tag/color，不动 note）
    await updateAnnotation(annotation.url, annotation.id, {
      tag: hasTag ? tag : null,
      color: hasTag ? tagConfig.color : null,
      updatedAt: Date.now()
    });

    // 更新内存中的 annotation
    annotation.tag = hasTag ? tag : null;
    annotation.color = hasTag ? tagConfig.color : null;
    annotation.updatedAt = Date.now();

    // 更新 DOM 样式：有标签=高亮，无标签=下划线（评论保留）
    if (hasTag) {
      mark.classList.remove('wa-underline');
      mark.style.backgroundColor = tagConfig.color;
      mark.dataset.tag = tag;
      showToast('已设为 ' + tagConfig.name);
    } else {
      // 移除标签：有评论则变下划线保留，无评论则删除整个实体
      if (annotation.note) {
        mark.classList.add('wa-underline');
        mark.style.backgroundColor = '';
        delete mark.dataset.tag;
        showToast('已移除标签，评论保留');
      } else {
        await removeAnnotation(annotation, mark);
        showToast('已删除');
      }
    }
  }

  function hideContextMenu() {
    if (currentMenu) {
      currentMenu.remove();
      currentMenu = null;
    }
    document.removeEventListener('mousedown', onMenuOutside, true);
  }

  function onMenuOutside(e) {
    if (currentMenu && !currentMenu.contains(e.target)) {
      hideContextMenu();
    }
  }

  // 删除标注
  // 删除整个标注实体（从 DOM 移除 + 从存储删除）
  async function removeAnnotation(annotation, mark) {
    if (mark && mark.parentNode) {
      const parent = mark.parentNode;
      while (mark.firstChild) {
        parent.insertBefore(mark.firstChild, mark);
      }
      parent.removeChild(mark);
      parent.normalize();
    }
    await deleteAnnotation(annotation.url, annotation.id);
  }

  // 只删除标注（清除 tag），评论保留
  async function removeTag(annotation, mark) {
    if (annotation.note) {
      // 有评论：清除标签，样式转为下划线
      await updateAnnotation(annotation.url, annotation.id, {
        tag: null,
        color: null,
        updatedAt: Date.now()
      });
      annotation.tag = null;
      annotation.color = null;
      mark.classList.add('wa-underline');
      mark.style.backgroundColor = '';
      delete mark.dataset.tag;
      showToast('已删除标注，评论保留');
    } else {
      // 无评论：删除整个实体
      await removeAnnotation(annotation, mark);
      showToast('已删除标注');
    }
  }

  // 只删除评论（清除 note），标注保留
  async function removeNote(annotation, mark) {
    if (annotation.tag) {
      // 有标注：清除评论，标注保留
      await updateAnnotation(annotation.url, annotation.id, {
        note: '',
        updatedAt: Date.now()
      });
      annotation.note = '';
      showToast('已删除评论，标注保留');
    } else {
      // 无标注：删除整个实体
      await removeAnnotation(annotation, mark);
      showToast('已删除评论');
    }
  }

  // ============================================================
  // 9. 侧边栏（本页标注列表）
  // ============================================================
  let currentSidebar = null;

  async function toggleSidebar() {
    if (currentSidebar) {
      currentSidebar.remove();
      currentSidebar = null;
      return;
    }
    const sidebar = document.createElement('div');
    sidebar.className = 'wa-sidebar';

    const header = document.createElement('div');
    header.className = 'wa-sidebar-header';
    const title = document.createElement('h3');
    title.className = 'wa-sidebar-title';
    title.textContent = '本页标注';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'wa-sidebar-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      sidebar.remove();
      currentSidebar = null;
    });
    header.appendChild(title);
    header.appendChild(closeBtn);
    sidebar.appendChild(header);

    const list = document.createElement('div');
    list.className = 'wa-sidebar-list';
    sidebar.appendChild(list);

    document.body.appendChild(sidebar);
    currentSidebar = sidebar;

    await renderSidebarList();
  }

  async function renderSidebarList() {
    if (!currentSidebar) return;
    const list = currentSidebar.querySelector('.wa-sidebar-list');
    const annotations = await getAnnotations(location.href);
    list.innerHTML = '';

    if (annotations.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'wa-sidebar-empty';
      empty.textContent = '本页还没有标注\n选中文字后点击标签即可添加';
      empty.style.whiteSpace = 'pre-line';
      list.appendChild(empty);
      return;
    }

    // 按创建时间倒序
    annotations.sort((a, b) => b.createdAt - a.createdAt);

    annotations.forEach((ann) => {
      const item = document.createElement('div');
      item.className = 'wa-sidebar-item';

      const text = document.createElement('p');
      text.className = 'wa-sidebar-item-text';
      text.textContent = ann.selectedText;
      item.appendChild(text);

      const meta = document.createElement('div');
      meta.className = 'wa-sidebar-item-meta';
      const tagConfig = TAGS[ann.tag] || TAGS.important;
      const dot = document.createElement('span');
      dot.style.display = 'inline-block';
      dot.style.width = '8px';
      dot.style.height = '8px';
      dot.style.borderRadius = '50%';
      dot.style.background = ann.color;
      meta.appendChild(dot);
      const tagSpan = document.createElement('span');
      tagSpan.textContent = tagConfig.name;
      meta.appendChild(tagSpan);
      const sep = document.createElement('span');
      sep.textContent = '·';
      meta.appendChild(sep);
      const time = document.createElement('span');
      time.textContent = formatTime(ann.createdAt);
      meta.appendChild(time);
      item.appendChild(meta);

      // 点击跳转到高亮
      item.addEventListener('click', () => {
        const mark = document.querySelector('mark.wa-highlight[data-id="' + ann.id + '"]');
        if (mark) {
          flashHighlight(mark);
        } else {
          showToast('找不到该标注位置');
        }
      });

      list.appendChild(item);
    });
  }

  // ============================================================
  // 10. 事件绑定
  // ============================================================

  // 监听鼠标抬起，检测文本选中
  document.addEventListener('mouseup', (e) => {
    // 忽略插件自身 UI 内的点击
    if (e.target.closest('.wa-toolbar') || e.target.closest('.wa-context-menu') ||
        e.target.closest('.wa-sidebar') || e.target.closest('.wa-bubble')) {
      return;
    }
    setTimeout(() => {
      const sel = window.getSelection();
      if (sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      const text = range.toString().trim();
      if (!text) return;
      // 选区不能跨越整个文档（避免误触发）
      if (text.length > 5000) return;
      showToolbar(range);
    }, 10);
  });

  // 滚动时隐藏工具栏和气泡
  window.addEventListener('scroll', () => {
    if (currentToolbar) hideToolbar();
    if (currentBubble) hideBubble();
    if (currentMenu) hideContextMenu();
  }, { passive: true });

  // 监听来自 background / popup 的消息
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || !msg.action) return;

    if (msg.action === 'toggleSidebar') {
      toggleSidebar();
      sendResponse({ ok: true });
    } else if (msg.action === 'getAnnotations') {
      getAnnotations(location.href).then((list) => {
        sendResponse({ annotations: list });
      });
      return true; // 异步响应
    } else if (msg.action === 'flashAnnotation') {
      const mark = document.querySelector('mark.wa-highlight[data-id="' + msg.id + '"]');
      if (mark) flashHighlight(mark, true);
      sendResponse({ ok: !!mark });
    } else if (msg.action === 'quickTag') {
      // 右键菜单快速标注：使用当前选区
      const sel = window.getSelection();
      if (sel.rangeCount && sel.toString().trim()) {
        currentRange = sel.getRangeAt(0);
        createAnnotation(msg.tag);
        sendResponse({ ok: true });
      } else {
        sendResponse({ ok: false, error: '请先用鼠标选中文本' });
        showToast('请先用鼠标选中文本');
      }
    } else if (msg.action === 'clearAllOnPage') {
      // 清空当前页所有高亮 DOM
      document.querySelectorAll('mark.wa-highlight').forEach((mark) => {
        const parent = mark.parentNode;
        if (!parent) return;
        while (mark.firstChild) {
          parent.insertBefore(mark.firstChild, mark);
        }
        parent.removeChild(mark);
        parent.normalize();
      });
      sendResponse({ ok: true });
    } else if (msg.action === 'ping') {
      sendResponse({ ok: true, url: location.href });
    }
  });

  // ============================================================
  // 11. 初始化
  // ============================================================
  // 还原高亮（restoreHighlights 内部已绑定事件）
  restoreHighlights();

  console.log('[Web Annotator] 内容脚本已加载');
})();
