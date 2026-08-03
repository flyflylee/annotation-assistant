import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/preact';
import { toastStore, showToast, ToastContainer } from '../../components/ui/Toast';

// @preact/signals 通过 rAF/microtask 异步刷新组件,等待下一帧
const flush = () => new Promise(r => setTimeout(r, 50));

beforeEach(() => {
  toastStore.value = [];
});

describe('Toast', () => {
  it('showToast 加入队列', async () => {
    render(<ToastContainer />);
    showToast('hello');
    await flush();
    expect(screen.getByText('hello')).toBeTruthy();
  });

  it('多条共存(最多 2)', async () => {
    render(<ToastContainer />);
    showToast('a');
    showToast('b');
    await flush();
    expect(screen.getByText('a')).toBeTruthy();
    expect(screen.getByText('b')).toBeTruthy();
  });

  it('超过 2 条移除最早的(U8)', async () => {
    render(<ToastContainer />);
    showToast('a');
    showToast('b');
    showToast('c');
    await flush();
    expect(screen.queryByText('a')).toBeNull();
    expect(screen.getByText('b')).toBeTruthy();
    expect(screen.getByText('c')).toBeTruthy();
  });

  it('容器有 aria-live 公告', () => {
    render(<ToastContainer />);
    const container = document.querySelector('.wa-toast-container');
    expect(container?.getAttribute('aria-live')).toBe('polite');
  });
});
