import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { Sidebar } from '../../components/Sidebar';
import type { Annotation } from '../../lib/types';

function makeAnn(id: string, overrides: Partial<Annotation> = {}): Annotation {
  return {
    id, url: 'u', domain: 'd', title: 't', selectedText: 'text' + id,
    note: '', tag: 'important', color: '#ffd83d', style: 'highlight',
    createdAt: Number(id) * 1000, updatedAt: Number(id) * 1000,
    selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 4 },
    ...overrides,
  };
}

describe('Sidebar', () => {
  it('空状态', () => {
    render(<Sidebar annotations={[]} onClose={() => {}} onJump={() => {}} />);
    expect(screen.getByText(/还没有标注/)).toBeTruthy();
  });

  it('渲染列表项', () => {
    render(<Sidebar annotations={[makeAnn('1'), makeAnn('2')]} onClose={() => {}} onJump={() => {}} />);
    expect(screen.getByText('text1')).toBeTruthy();
    expect(screen.getByText('text2')).toBeTruthy();
  });

  it('点击项触发 onJump', () => {
    const fn = vi.fn();
    render(<Sidebar annotations={[makeAnn('1')]} onClose={() => {}} onJump={fn} />);
    fireEvent.click(screen.getByText('text1'));
    expect(fn).toHaveBeenCalledWith('1');
  });

  it('annotations 变化时重渲染(U6)', () => {
    const { rerender } = render(<Sidebar annotations={[makeAnn('1')]} onClose={() => {}} onJump={() => {}} />);
    expect(screen.getByText('text1')).toBeTruthy();
    rerender(<Sidebar annotations={[makeAnn('1'), makeAnn('2')]} onClose={() => {}} onJump={() => {}} />);
    expect(screen.getByText('text2')).toBeTruthy();
  });

  it('关闭按钮触发 onClose', () => {
    const fn = vi.fn();
    render(<Sidebar annotations={[]} onClose={fn} onJump={() => {}} />);
    fireEvent.click(screen.getByLabelText('关闭侧边栏'));
    expect(fn).toHaveBeenCalledOnce();
  });
});
