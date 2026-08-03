/* ============================================================
 * 网页标注助手 - Background Service Worker
 * 职责：右键菜单、消息路由、数据导出、文件下载
 * ============================================================ */

// 标签配置（与 content.js 保持一致）
const TAGS = {
  important: { name: '重点', color: '#ffd83d', icon: '★' },
  question:  { name: '疑问', color: '#ff9eb5', icon: '?' },
  quote:     { name: '引用', color: '#a8d8ff', icon: '❝' },
  todo:      { name: '待办', color: '#b8e986', icon: '✓' },
  custom:    { name: '自定义', color: '#d4b8ff', icon: '✦' }
};

const STORAGE_PREFIX = 'wa:';

// ============================================================
// 安装时初始化右键菜单
// ============================================================
chrome.runtime.onInstalled.addListener(() => {
  // 右键菜单：打开侧边栏
  chrome.contextMenus.create({
    id: 'wa-toggle-sidebar',
    title: '打开标注侧边栏',
    contexts: ['page', 'selection']
  });

  // 右键菜单：对选中文本快速标注（父菜单必须先创建）
  chrome.contextMenus.create({
    id: 'wa-tag-parent',
    title: '快速标注为...',
    contexts: ['selection']
  });
  Object.entries(TAGS).forEach(([key, tag]) => {
    chrome.contextMenus.create({
      id: 'wa-tag-' + key,
      parentId: 'wa-tag-parent',
      title: tag.icon + ' ' + tag.name,
      contexts: ['selection']
    });
  });
});

// ============================================================
// 右键菜单点击处理
// ============================================================

// 检查 tab 是否可操作（id 有效 + 是 http/https 页面）
function isTabValid(tab) {
  if (!tab || typeof tab.id !== 'number' || tab.id <= 0) return false;
  if (!tab.url) return false;
  return /^https?:\/\//i.test(tab.url);
}

// 向 content script 发消息，失败则注入后重试
async function sendToContent(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (e) {
    // content script 未注入，手动注入后重试
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['content/content.js']
      });
      await chrome.scripting.insertCSS({
        target: { tabId: tabId },
        files: ['content/content.css']
      });
      return await chrome.tabs.sendMessage(tabId, message);
    } catch (e2) {
      console.warn('[WA] 无法与页面通信:', e2.message);
      return null;
    }
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  // 校验 tab 有效性，避免在 chrome:// 等特殊页面报错
  if (!isTabValid(tab)) {
    console.log('[WA] 当前页面不支持标注（可能是浏览器内置页面）');
    return;
  }

  if (info.menuItemId === 'wa-toggle-sidebar') {
    await sendToContent(tab.id, { action: 'toggleSidebar' });
  } else if (info.menuItemId.startsWith('wa-tag-')) {
    const tag = info.menuItemId.replace('wa-tag-', '');
    await sendToContent(tab.id, {
      action: 'quickTag',
      tag: tag,
      selectedText: info.selectionText
    });
  }
});

// ============================================================
// 消息路由
// ============================================================
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.action) return;

  // 导出所有标注
  if (msg.action === 'exportAll') {
    exportAllAnnotations(msg.format || 'json').then((result) => {
      sendResponse(result);
    });
    return true;
  }

  // 导出当前页标注
  if (msg.action === 'exportPage') {
    exportPageAnnotations(msg.url, msg.format || 'json').then((result) => {
      sendResponse(result);
    });
    return true;
  }

  // 下载文件
  if (msg.action === 'download') {
    downloadFile(msg.filename, msg.content, msg.mime).then(() => {
      sendResponse({ ok: true });
    }).catch((err) => {
      sendResponse({ ok: false, error: err.message });
    });
    return true;
  }

  // 获取所有已标注的页面列表
  if (msg.action === 'getAllPages') {
    getAllPages().then((pages) => {
      sendResponse({ pages: pages });
    });
    return true;
  }

  // 清空所有标注
  if (msg.action === 'clearAll') {
    clearAllAnnotations().then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }

  // 删除指定页面的所有标注
  if (msg.action === 'clearPage') {
    chrome.storage.local.remove(STORAGE_PREFIX + msg.url, () => {
      sendResponse({ ok: true });
    });
    return true;
  }
});

// ============================================================
// 数据导出
// ============================================================

// 获取所有标注数据
async function getAllAnnotations() {
  return new Promise((resolve) => {
    chrome.storage.local.get(null, (all) => {
      const result = [];
      Object.entries(all).forEach(([key, list]) => {
        if (key.startsWith(STORAGE_PREFIX) && Array.isArray(list)) {
          result.push(...list);
        }
      });
      resolve(result);
    });
  });
}

// 获取所有已标注页面（去重 + 统计）
async function getAllPages() {
  const all = await getAllAnnotations();
  const map = {};
  all.forEach((ann) => {
    if (!map[ann.url]) {
      map[ann.url] = {
        url: ann.url,
        domain: ann.domain,
        title: ann.title,
        count: 0,
        tagCount: 0,
        noteCount: 0,
        lastAt: 0
      };
    }
    map[ann.url].count++;
    if (ann.tag) map[ann.url].tagCount++;
    if (ann.note) map[ann.url].noteCount++;
    if (ann.updatedAt > map[ann.url].lastAt) {
      map[ann.url].lastAt = ann.updatedAt;
    }
  });
  return Object.values(map).sort((a, b) => b.lastAt - a.lastAt);
}

// 导出所有标注
async function exportAllAnnotations(format) {
  const all = await getAllAnnotations();
  if (all.length === 0) {
    return { ok: false, error: '没有可导出的标注' };
  }
  if (format === 'json') {
    return { ok: true, content: exportAsJSON(all), filename: makeFilename('all', 'json') };
  } else {
    return { ok: true, content: exportAsMarkdown(all), filename: makeFilename('all', 'md') };
  }
}

// 导出单页标注
async function exportPageAnnotations(url, format) {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_PREFIX + url], (result) => {
      const list = result[STORAGE_PREFIX + url] || [];
      if (list.length === 0) {
        resolve({ ok: false, error: '该页面没有标注' });
        return;
      }
      if (format === 'json') {
        resolve({
          ok: true,
          content: exportAsJSON(list),
          filename: makeFilename(list[0].title || 'page', 'json')
        });
      } else {
        resolve({
          ok: true,
          content: exportAsMarkdown(list),
          filename: makeFilename(list[0].title || 'page', 'md')
        });
      }
    });
  });
}

// 生成 JSON 字符串（增强版：含统计信息）
function exportAsJSON(annotations) {
  // 标签统计
  const tagStats = {};
  const domainStats = {};
  annotations.forEach((ann) => {
    tagStats[ann.tag] = (tagStats[ann.tag] || 0) + 1;
    domainStats[ann.domain] = (domainStats[ann.domain] || 0) + 1;
  });

  const data = {
    meta: {
      exporter: '网页标注助手 Web Annotator',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      total: annotations.length,
      tagStats: tagStats,
      domainStats: domainStats
    },
    annotations: annotations
  };
  return JSON.stringify(data, null, 2);
}

// 生成 Markdown 笔记（增强版：含目录、统计、序号）
function exportAsMarkdown(annotations) {
  const lines = [];
  const exportTime = formatTime(Date.now());

  // 标题
  lines.push('# 网页标注导出');
  lines.push('');
  lines.push('> 导出时间：' + exportTime);
  lines.push('> 共 ' + annotations.length + ' 条标注');

  // 标签统计
  const tagStats = {};
  annotations.forEach((ann) => {
    tagStats[ann.tag] = (tagStats[ann.tag] || 0) + 1;
  });
  const statsLine = Object.entries(tagStats)
    .map(([t, c]) => (TAGS[t] || TAGS.custom).name + ' ' + c)
    .join(' | ');
  lines.push('> 标签统计：' + statsLine);
  lines.push('');

  // 按页面分组
  const byPage = {};
  const pageOrder = [];
  annotations.forEach((ann) => {
    if (!byPage[ann.url]) {
      byPage[ann.url] = [];
      pageOrder.push(ann.url);
    }
    byPage[ann.url].push(ann);
  });

  // 目录
  lines.push('## 目录');
  lines.push('');
  pageOrder.forEach((url, i) => {
    const list = byPage[url];
    const title = list[0].title || list[0].domain || url;
    lines.push((i + 1) + '. [' + title + '](' + url + ') — ' + list.length + ' 条');
  });
  lines.push('');
  lines.push('---');
  lines.push('');

  // 各页面详情
  pageOrder.forEach((url, i) => {
    const list = byPage[url];
    const first = list[0];
    const title = first.title || first.domain || url;

    lines.push('## ' + (i + 1) + '. ' + title);
    lines.push('');
    lines.push('**链接**：' + url);
    lines.push('**标注数**：' + list.length + ' 条');

    // 本页标签分布
    const pageTagStats = {};
    list.forEach((ann) => {
      pageTagStats[ann.tag] = (pageTagStats[ann.tag] || 0) + 1;
    });
    const pageStatsLine = Object.entries(pageTagStats)
      .map(([t, c]) => (TAGS[t] || TAGS.custom).icon + ' ' + (TAGS[t] || TAGS.custom).name + ' ' + c)
      .join('  ');
    lines.push('**标签分布**：' + pageStatsLine);
    lines.push('');

    // 按标签分组
    const byTag = {};
    list.forEach((ann) => {
      if (!byTag[ann.tag]) byTag[ann.tag] = [];
      byTag[ann.tag].push(ann);
    });

    Object.entries(byTag).forEach(([tag, items]) => {
      const tagConfig = TAGS[tag] || TAGS.custom;
      lines.push('### ' + tagConfig.icon + ' ' + tagConfig.name + '（' + items.length + ' 条）');
      lines.push('');

      items.forEach((ann, idx) => {
        // 序号 + 引用原文
        const text = ann.selectedText.replace(/\n/g, '\n> ');
        lines.push('**' + (idx + 1) + '.** > ' + text);
        lines.push('');
        // 评论
        if (ann.note) {
          lines.push('💬 ' + ann.note.replace(/\n/g, '\n'));
          lines.push('');
        }
        // 时间
        lines.push('_' + formatTime(ann.createdAt) + '_');
        lines.push('');
      });
    });

    lines.push('---');
    lines.push('');
  });

  return lines.join('\n');
}

// 生成文件名
function makeFilename(base, ext) {
  const safe = base.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
  const ts = new Date().toISOString().slice(0, 10);
  return 'web-annotator-' + safe + '-' + ts + '.' + ext;
}

// 格式化时间
function formatTime(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
         ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

// ============================================================
// 文件下载
// ============================================================
async function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime || 'text/plain' });
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => {
      const url = reader.result;
      chrome.downloads.download({
        url: url,
        filename: filename,
        saveAs: true
      }, (downloadId) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(downloadId);
        }
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// 清空所有标注
async function clearAllAnnotations() {
  return new Promise((resolve) => {
    chrome.storage.local.get(null, (all) => {
      const keysToRemove = Object.keys(all).filter(k => k.startsWith(STORAGE_PREFIX));
      chrome.storage.local.remove(keysToRemove, () => resolve());
    });
  });
}

console.log('[Web Annotator] Background service worker 已启动');
