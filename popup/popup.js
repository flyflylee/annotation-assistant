/* ============================================================
 * 网页标注助手 - Popup 逻辑
 * 职责：显示统计、管理页面列表、触发导出/清空
 * ============================================================ */

// 当前选中的导出格式
let currentFormat = 'markdown';

document.addEventListener('DOMContentLoaded', init);

async function init() {
  bindFormatToggle();
  bindEvents();
  await renderCurrentPage();
  await renderPagesList();
}

// 显示 Toast
function showToast(msg) {
  const old = document.querySelector('.toast');
  if (old) old.remove();
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2000);
}

// 格式化时间
function formatTime(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
         ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

// 获取当前活动标签页
async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// 格式切换
function bindFormatToggle() {
  document.querySelectorAll('.format-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.format-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentFormat = btn.dataset.format;
    });
  });
}

// 渲染当前页统计
async function renderCurrentPage() {
  const tab = await getActiveTab();
  if (!tab) return;

  document.getElementById('pageTitle').textContent = tab.title || tab.url;
  document.getElementById('pageTitle').title = tab.url;

  // 向 content script 询问当前页标注
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'getAnnotations' });
    if (response && response.annotations) {
      const list = response.annotations;
      const tagCount = list.filter(a => a.tag).length;
      const noteCount = list.filter(a => a.note).length;
      document.getElementById('tagCount').textContent = tagCount;
      document.getElementById('noteCount').textContent = noteCount;
    } else {
      document.getElementById('tagCount').textContent = '0';
      document.getElementById('noteCount').textContent = '0';
    }
  } catch (e) {
    // content script 未注入（可能是特殊页面）
    document.getElementById('tagCount').textContent = '0';
    document.getElementById('noteCount').textContent = '0';
  }
}

// 渲染已标注页面列表
async function renderPagesList() {
  let pages = [];
  try {
    const res = await chrome.runtime.sendMessage({ action: 'getAllPages' });
    pages = (res && res.pages) || [];
  } catch (e) {
    console.error('[WA] 获取页面列表失败:', e);
  }
  const listEl = document.getElementById('pagesList');
  const badge = document.getElementById('totalBadge');

  badge.textContent = pages.length;

  if (pages.length === 0) {
    listEl.innerHTML = '<div class="empty">还没有任何标注<br>选中网页文字开始标注吧</div>';
    return;
  }

  listEl.innerHTML = pages.map((p) => {
    const title = p.title || p.domain || p.url;
    return `
      <div class="page-item" data-url="${escapeAttr(p.url)}">
        <div class="page-item-title" title="${escapeAttr(p.url)}">${escapeHtml(title)}</div>
        <div class="page-item-meta">
          <span>${escapeHtml(p.domain)} · ${formatTime(p.lastAt)}</span>
          <span class="page-item-counts">
            <span class="page-item-tag">${p.tagCount}标</span>
            <span class="page-item-note">${p.noteCount}评</span>
          </span>
        </div>
        <div class="page-item-actions">
          <button class="btn" data-act="open">跳转</button>
          <button class="btn" data-act="export">导出</button>
          <button class="btn btn-danger" data-act="delete">删除</button>
        </div>
      </div>
    `;
  }).join('');

  // 绑定页面项操作
  listEl.querySelectorAll('.page-item').forEach((item) => {
    const url = item.dataset.url;
    item.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.dataset.act;
        if (act === 'open') openPage(url);
        else if (act === 'export') exportSinglePage(url);
        else if (act === 'delete') deletePage(url, item);
      });
    });
    // 点击整行跳转
    item.addEventListener('click', () => openPage(url));
  });
}

// 跳转到页面
function openPage(url) {
  chrome.tabs.create({ url: url });
  window.close();
}

// 导出单个页面
async function exportSinglePage(url) {
  const res = await chrome.runtime.sendMessage({
    action: 'exportPage',
    url: url,
    format: currentFormat
  });
  if (res.ok) {
    await chrome.runtime.sendMessage({
      action: 'download',
      filename: res.filename,
      content: res.content,
      mime: currentFormat === 'json' ? 'application/json' : 'text/markdown'
    });
    showToast('已导出：' + res.filename);
  } else {
    showToast(res.error || '导出失败');
  }
}

// 删除单个页面标注
async function deletePage(url, itemEl) {
  if (!confirm('确定删除该页面的所有标注和评论？')) return;
  await chrome.runtime.sendMessage({ action: 'clearPage', url: url });
  // 如果删除的是当前页，通知 content script 移除页面上的标注 DOM
  const tab = await getActiveTab();
  if (tab && tab.url === url && tab.id) {
    try {
      await chrome.tabs.sendMessage(tab.id, { action: 'clearAllOnPage' });
    } catch (e) {
      // content script 可能未注入，忽略
    }
  }
  itemEl.remove();
  showToast('已删除');
  await renderCurrentPage();
  await renderPagesList();
}

// 绑定按钮事件
function bindEvents() {
  // 查看本页标注（侧边栏）
  document.getElementById('btnSidebar').addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab || !tab.id) return;
    try {
      await chrome.tabs.sendMessage(tab.id, { action: 'toggleSidebar' });
    } catch (e) {
      showToast('当前页面不支持标注');
      return;
    }
    window.close();
  });

  // 导出本页
  document.getElementById('btnExportPage').addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab) return;
    const res = await chrome.runtime.sendMessage({
      action: 'exportPage',
      url: tab.url,
      format: currentFormat
    });
    if (res.ok) {
      await chrome.runtime.sendMessage({
        action: 'download',
        filename: res.filename,
        content: res.content,
        mime: currentFormat === 'json' ? 'application/json' : 'text/markdown'
      });
      showToast('已导出：' + res.filename);
    } else {
      showToast(res.error || '导出失败');
    }
  });

  // 导出全部
  document.getElementById('btnExportAll').addEventListener('click', async () => {
    const res = await chrome.runtime.sendMessage({
      action: 'exportAll',
      format: currentFormat
    });
    if (res.ok) {
      await chrome.runtime.sendMessage({
        action: 'download',
        filename: res.filename,
        content: res.content,
        mime: currentFormat === 'json' ? 'application/json' : 'text/markdown'
      });
      showToast('已导出：' + res.filename);
    } else {
      showToast(res.error || '导出失败');
    }
  });

  // 清空所有
  document.getElementById('btnClearAll').addEventListener('click', async () => {
    if (!confirm('确定要清空所有标注和评论吗？此操作不可恢复。')) return;
    await chrome.runtime.sendMessage({ action: 'clearAll' });
    // 通知当前页 content script 移除页面上的高亮
    const tab = await getActiveTab();
    if (tab && tab.id) {
      try {
        await chrome.tabs.sendMessage(tab.id, { action: 'clearAllOnPage' });
      } catch (e) {
        // content script 可能未注入，忽略
      }
    }
    showToast('已清空所有标注');
    setTimeout(() => location.reload(), 800);
  });
}

// HTML 转义
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
