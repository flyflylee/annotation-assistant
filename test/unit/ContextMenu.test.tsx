import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { ContextMenu } from '../../components/ContextMenu';
import type { Annotation } from '../../lib/types';

const ann: Annotation = {
  id: '1', url: 'u', domain: 'd', title: 't',
  selectedText: 'txt', note: '评论', tag: 'important', color: '#ffd83d',
  style: 'highlight', createdAt: 1, updatedAt: 1,
  selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 3 },
};

describe('ContextMenu', () => {
  it('有 tag + note 时显示全部菜单项', () => {
    render(<ContextMenu annotation={ann} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={() => {}} onRemoveNote={() => {}} onDelete={() => {}} />);
    expect(screen.getByText(/编辑评论/)).toBeTruthy();
    expect(screen.getByText(/修改标签/)).toBeTruthy();
    expect(screen.getByText(/复制文本/)).toBeTruthy();
    expect(screen.getByText(/删除标注/)).toBeTruthy();
    expect(screen.getByText(/删除评论/)).toBeTruthy();
  });

  it('无 tag 时不显示删除标注', () => {
    render(<ContextMenu annotation={{ ...ann, tag: null }} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={() => {}} onRemoveNote={() => {}} onDelete={() => {}} />);
    expect(screen.queryByText(/删除标注/)).toBeNull();
  });

  it('无 note 时不显示删除评论', () => {
    render(<ContextMenu annotation={{ ...ann, note: '' }} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={() => {}} onRemoveNote={() => {}} onDelete={() => {}} />);
    expect(screen.queryByText(/删除评论/)).toBeNull();
  });

  it('删除标注需二次确认(U7)', () => {
    const fn = vi.fn();
    render(<ContextMenu annotation={ann} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={fn} onRemoveNote={() => {}} onDelete={() => {}} />);
    // 第一次点击进入确认态
    fireEvent.click(screen.getByText(/删除标注/));
    expect(fn).not.toHaveBeenCalled();
    // 确认按钮出现
    const confirm = screen.getByText(/确认删除标注/);
    fireEvent.click(confirm);
    expect(fn).toHaveBeenCalledOnce();
  });

  it('删除评论需二次确认(U7)', () => {
    const fn = vi.fn();
    render(<ContextMenu annotation={ann} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={() => {}} onRemoveNote={fn} onDelete={() => {}} />);
    fireEvent.click(screen.getByText(/删除评论/));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(/确认删除评论/));
    expect(fn).toHaveBeenCalledOnce();
  });

  it('无 note 时编辑显示"添加评论"', () => {
    render(<ContextMenu annotation={{ ...ann, note: '' }} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={() => {}} onRemoveNote={() => {}} onDelete={() => {}} />);
    expect(screen.getByText(/添加评论/)).toBeTruthy();
  });

  it('容器有 role=menu', () => {
    render(<ContextMenu annotation={ann} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={() => {}} onRemoveNote={() => {}} onDelete={() => {}} />);
    expect(document.querySelector('[role="menu"]')).toBeTruthy();
  });
});
