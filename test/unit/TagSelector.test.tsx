import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { TagSelector } from '../../components/TagSelector';

describe('TagSelector', () => {
  it('渲染 5 个标签选项', () => {
    render(<TagSelector currentTag={null} onSelect={() => {}} onRemove={() => {}} />);
    expect(screen.getAllByText(/重点|疑问|引用|待办|自定义/)).toHaveLength(5);
  });

  it('有 currentTag 时显示移除选项', () => {
    render(<TagSelector currentTag="important" onSelect={() => {}} onRemove={() => {}} />);
    expect(screen.getByText(/移除标签/)).toBeTruthy();
  });

  it('无 currentTag 时不显示移除选项', () => {
    render(<TagSelector currentTag={null} onSelect={() => {}} onRemove={() => {}} />);
    expect(screen.queryByText(/移除标签/)).toBeNull();
  });

  it('点标签触发 onSelect', () => {
    const fn = vi.fn();
    render(<TagSelector currentTag={null} onSelect={fn} onRemove={() => {}} />);
    fireEvent.click(screen.getByText(/重点/));
    expect(fn).toHaveBeenCalledWith('important');
  });
});
