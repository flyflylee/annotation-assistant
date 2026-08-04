import { useState, useEffect } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { Button } from '../../components/ui/Button';
import { formatTime } from '../../lib/markdown';
import { showToast, ToastContainer } from '../../components/ui/Toast';
import type { PageInfo } from '../../lib/types';

interface TabInfo {
  id?: number;
  url?: string;
  title?: string;
}

export function Popup() {
  const [tab, setTab] = useState<TabInfo | null>(null);
  const [tagCount, setTagCount] = useState(0);
  const [noteCount, setNoteCount] = useState(0);
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [format, setFormat] = useState<'markdown' | 'json'>('markdown');
  // 自定义确认弹窗(扩展 popup 里原生 confirm() 不可靠,会卡死)
  const [confirmState, setConfirmState] = useState<{ msg: string; onYes: () => void } | null>(null);
  function askConfirm(msg: string, onYes: () => void) {
    setConfirmState({ msg, onYes });
  }

  useEffect(() => {
    void init();
  }, []);

  async function init() {
    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    setTab(activeTab as TabInfo);
    if (activeTab?.id) {
      try {
        const res = await browser.tabs.sendMessage(activeTab.id, { action: 'getAnnotations' });
        if (res?.annotations) {
          setTagCount(res.annotations.filter((a: { tag: string | null }) => a.tag).length);
          setNoteCount(res.annotations.filter((a: { note: string }) => a.note).length);
        }
      } catch {
        // content script 未注入(可能是特殊页面)
      }
    }
    const pageRes = await browser.runtime.sendMessage({ action: 'getAllPages' });
    setPages(pageRes?.pages || []);
  }

  async function handleExport(which: 'page' | 'all', explicitUrl?: string) {
    const url = which === 'page' ? (explicitUrl ?? tab?.url) : undefined;
    const res = await browser.runtime.sendMessage({
      action: which === 'page' ? 'exportPage' : 'exportAll',
      url, format,
    });
    if (res?.ok) {
      await browser.runtime.sendMessage({
        action: 'download',
        filename: res.filename, content: res.content,
        mime: format === 'json' ? 'application/json' : 'text/markdown',
      });
      showToast('已导出：' + res.filename);
    } else {
      showToast(res?.error || '导出失败');
    }
  }

  async function handleClearAll() {
    askConfirm('确定清空所有标注？此操作不可恢复。', async () => {
      await browser.runtime.sendMessage({ action: 'clearAll' });
      if (tab?.id) {
        try { await browser.tabs.sendMessage(tab.id, { action: 'clearAllOnPage' }); } catch {}
      }
      showToast('已清空所有标注');
      setTimeout(() => location.reload(), 800);
    });
  }

  async function handleClearPage(url: string) {
    askConfirm('确定删除该页面的所有标注？', async () => {
      await browser.runtime.sendMessage({ action: 'clearPage', url });
      // 如果删的是当前页,通知 content script 移除页面上的高亮 DOM
      // (否则 storage 删了但 DOM 还在,刷新才消失)
      if (tab?.url === url && tab.id) {
        try { await browser.tabs.sendMessage(tab.id, { action: 'clearAllOnPage' }); } catch {}
      }
      setPages(pages.filter(p => p.url !== url));
      showToast('已删除');
    });
  }

  async function openSidebar() {
    if (tab?.id) {
      try { await browser.tabs.sendMessage(tab.id, { action: 'toggleSidebar' }); } catch {}
      window.close();
    }
  }

  async function openPage(url: string) {
    await browser.tabs.create({ url });
    window.close();
  }

  return (
    <div class="popup">
      <header class="header">
        <div class="logo">
          <img src="/icons/icon48.png" width="26" height="26" alt="logo" />
          <span>网页标注助手</span>
        </div>
        <span class="version">v1.0</span>
      </header>

      <section class="section">
        <div class="section-title">当前页面</div>
        <div class="current-page">
          <div class="page-title" title={tab?.url}>{tab?.title || tab?.url || '加载中...'}</div>
          <div class="page-stats">
            <div class="stat-item"><span class="stat-num">{tagCount}</span><span class="stat-label">标注</span></div>
            <span class="stat-divider">|</span>
            <div class="stat-item"><span class="stat-num">{noteCount}</span><span class="stat-label">评论</span></div>
          </div>
        </div>
        <Button block onClick={openSidebar}>📋 查看本页标注</Button>
      </section>

      <section class="section">
        <div class="section-title">导出标注</div>
        <div class="format-toggle">
          <button class={format === 'markdown' ? 'format-btn active' : 'format-btn'} onClick={() => setFormat('markdown')}>Markdown</button>
          <button class={format === 'json' ? 'format-btn active' : 'format-btn'} onClick={() => setFormat('json')}>JSON</button>
        </div>
        <div class="action-row">
          <Button onClick={() => handleExport('page')}>⬇ 导出本页</Button>
          <Button onClick={() => handleExport('all')}>⬇ 导出全部</Button>
        </div>
      </section>

      <section class="section section-pages">
        <div class="section-title">
          已标注页面
          <span class="badge">{pages.length}</span>
        </div>
        <div class="pages-list">
          {pages.length === 0 ? (
            <div class="empty">还没有任何标注<br />选中网页文字开始标注吧</div>
          ) : pages.map(p => (
            <div key={p.url} class="page-item" onClick={() => openPage(p.url)}>
              <div class="page-item-title">{p.title || p.domain || p.url}</div>
              <div class="page-item-meta">
                <span>{p.domain} · {formatTime(p.lastAt)}</span>
                <span class="page-item-counts">
                  <span class="tag-count">{p.tagCount}标</span>
                  <span class="note-count">{p.noteCount}评</span>
                </span>
              </div>
              <div class="page-item-actions">
                <Button onClick={(e) => { e.stopPropagation(); openPage(p.url); }}>跳转</Button>
                <Button onClick={(e) => { e.stopPropagation(); void handleExport('page', p.url); }}>导出</Button>
                <Button variant="danger" onClick={(e) => { e.stopPropagation(); handleClearPage(p.url); }}>删除</Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section class="section-danger">
        <Button variant="danger" block onClick={handleClearAll}>🗑 清空标注和评论</Button>
      </section>

      <ToastContainer />

      {confirmState && (
        <div class="wa-confirm-mask">
          <div class="wa-confirm-dialog" role="alertdialog" aria-label="确认操作">
            <p class="wa-confirm-msg">{confirmState.msg}</p>
            <div class="wa-confirm-actions">
              <Button onClick={() => setConfirmState(null)}>取消</Button>
              <Button variant="danger" onClick={() => { confirmState.onYes(); setConfirmState(null); }}>确认</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
