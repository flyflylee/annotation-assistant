import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/preact';
import { Bubble } from '../../components/Bubble';
import type { Annotation } from '../../lib/types';

const ann: Annotation = {
  id: '1', url: 'u', domain: 'd', title: 't',
  selectedText: 'txt', note: '评论内容', tag: 'important', color: '#ffd83d',
  style: 'highlight', createdAt: 1700000000000, updatedAt: 1700000000000,
  selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 3 },
};

describe('Bubble', () => {
  it('显示标签和评论', () => {
    render(<Bubble annotation={ann} onEdit={() => {}} />);
    expect(screen.getByText(/重点/)).toBeTruthy();
    expect(screen.getByText('评论内容')).toBeTruthy();
  });

  it('无评论显示"无评论"', () => {
    render(<Bubble annotation={{ ...ann, note: '' }} onEdit={() => {}} />);
    expect(screen.getByText('无评论')).toBeTruthy();
  });

  it('无标签时不渲染标签徽章', () => {
    render(<Bubble annotation={{ ...ann, tag: null }} onEdit={() => {}} />);
    expect(screen.queryByText(/重点/)).toBeNull();
  });

  it('显示时间', () => {
    render(<Bubble annotation={ann} onEdit={() => {}} />);
    expect(screen.getByText(/\d{4}-\d{2}-\d{2}/)).toBeTruthy();
  });

  it('有编辑按钮', () => {
    render(<Bubble annotation={ann} onEdit={() => {}} />);
    expect(screen.getByLabelText('编辑评论')).toBeTruthy();
  });
});
