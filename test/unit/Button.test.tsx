import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { Button } from '../../components/ui/Button';

describe('Button', () => {
  it('渲染 children', () => {
    render(<Button>保存</Button>);
    expect(screen.getByText('保存')).toBeTruthy();
  });

  it('点击触发 onClick', () => {
    const fn = vi.fn();
    render(<Button onClick={fn}>点我</Button>);
    fireEvent.click(screen.getByText('点我'));
    expect(fn).toHaveBeenCalledOnce();
  });

  it('variant=danger 加 aria-label', () => {
    render(<Button variant="danger" aria-label="删除标注">删</Button>);
    const btn = screen.getByLabelText('删除标注');
    expect(btn).toBeTruthy();
  });

  it('block 属性加 wa-btn-block class', () => {
    render(<Button block>满宽</Button>);
    const btn = screen.getByText('满宽');
    expect(btn.className).toContain('wa-btn-block');
  });
});
