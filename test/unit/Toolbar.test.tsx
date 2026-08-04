import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { Toolbar } from '../../components/Toolbar';

describe('Toolbar', () => {
  it('渲染 5 个标签按钮', () => {
    render(<Toolbar onSelectTag={() => {}} onStartComment={() => {}} />);
    expect(screen.getByText(/重点/)).toBeTruthy();
    expect(screen.getByText(/疑问/)).toBeTruthy();
    expect(screen.getByText(/引用/)).toBeTruthy();
    expect(screen.getByText(/待办/)).toBeTruthy();
    expect(screen.getByText(/自定义/)).toBeTruthy();
  });

  it('点标签触发 onSelectTag', () => {
    const fn = vi.fn();
    render(<Toolbar onSelectTag={fn} onStartComment={() => {}} />);
    fireEvent.click(screen.getByText(/重点/));
    expect(fn).toHaveBeenCalledWith('important');
  });

  it('点评论触发 onStartComment', () => {
    const fn = vi.fn();
    render(<Toolbar onSelectTag={() => {}} onStartComment={fn} />);
    fireEvent.click(screen.getByText(/写评论/));
    expect(fn).toHaveBeenCalledOnce();
  });

  it('标签按钮有 aria-label', () => {
    render(<Toolbar onSelectTag={() => {}} onStartComment={() => {}} />);
    expect(screen.getByLabelText('标注为重点')).toBeTruthy();
  });

  it('容器有 role=dialog', () => {
    render(<Toolbar onSelectTag={() => {}} onStartComment={() => {}} />);
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
  });
});
