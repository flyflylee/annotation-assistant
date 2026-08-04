import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/preact';
import { TagBadge } from '../../components/ui/TagBadge';

describe('TagBadge', () => {
  it('渲染 icon + name', () => {
    render(<TagBadge tag="important" />);
    expect(screen.getByText(/重点/)).toBeTruthy();
  });

  it('无 tag 时不渲染', () => {
    const { container } = render(<TagBadge tag={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('question 标签', () => {
    render(<TagBadge tag="question" />);
    expect(screen.getByText(/疑问/)).toBeTruthy();
  });
});
