import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { CommentEditor } from '../../components/CommentEditor';

describe('CommentEditor', () => {
  it('回填初始值', () => {
    render(<CommentEditor initialNote="旧评论" onSave={() => {}} onCancel={() => {}} onDelete={() => {}} hasTag={false} />);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('旧评论');
  });

  it('挂载后有 textarea(自动聚焦 U5)', () => {
    render(<CommentEditor initialNote="" onSave={() => {}} onCancel={() => {}} onDelete={() => {}} hasTag={false} />);
    expect(screen.getByRole('textbox')).toBeTruthy();
  });

  it('Ctrl+Enter 触发保存(U4)', () => {
    const fn = vi.fn();
    render(<CommentEditor initialNote="" onSave={fn} onCancel={() => {}} onDelete={() => {}} hasTag={false} />);
    const ta = screen.getByRole('textbox');
    fireEvent.input(ta, { target: { value: '新评论' } });
    fireEvent.keyDown(ta, { key: 'Enter', ctrlKey: true });
    expect(fn).toHaveBeenCalledWith('新评论');
  });

  it('Esc 触发取消(U4)', () => {
    const fn = vi.fn();
    render(<CommentEditor initialNote="" onSave={() => {}} onCancel={fn} onDelete={() => {}} hasTag={false} />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(fn).toHaveBeenCalledOnce();
  });

  it('空评论 + 无标签时保存触发删除', () => {
    const delFn = vi.fn();
    render(<CommentEditor initialNote="" onSave={() => {}} onCancel={() => {}} onDelete={delFn} hasTag={false} />);
    fireEvent.click(screen.getByText('保存'));
    expect(delFn).toHaveBeenCalledOnce();
  });

  it('有内容时保存触发 onSave', () => {
    const fn = vi.fn();
    render(<CommentEditor initialNote="" onSave={fn} onCancel={() => {}} onDelete={() => {}} hasTag={false} />);
    const ta = screen.getByRole('textbox');
    fireEvent.input(ta, { target: { value: '内容' } });
    fireEvent.click(screen.getByText('保存'));
    expect(fn).toHaveBeenCalledWith('内容');
  });
});
