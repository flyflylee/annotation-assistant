import { describe, it, expect } from 'vitest';
import { positionNear } from '../../lib/geometry';

// mock getBoundingClientRect
function mockRect(el: HTMLElement, rect: { left: number; top: number; width: number; height: number; bottom: number; right: number }) {
  el.getBoundingClientRect = () => rect as DOMRect;
}

// rect 输入(模拟 Range.getBoundingClientRect() 的返回)
function rect(left: number, top: number, width: number, height: number) {
  return { left, top, width, height, bottom: top + height, right: left + width };
}

describe('positionNear', () => {
  it('默认居中对齐 + 放在锚点下方(还原旧版工具栏行为)', () => {
    const anchorRect = rect(100, 200, 50, 20);  // 选区
    const el = document.createElement('div');
    mockRect(el, { left: 0, top: 0, width: 80, height: 40, bottom: 40, right: 80 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, writable: true });

    const pos = positionNear(anchorRect, el, { offsetY: 8 });
    // 居中:锚点中心 125 - el 宽度一半 40 = 85
    expect(pos.left).toBe(100 + 25 - 40);
    expect(pos.top).toBe(220 + 8);
  });

  it('align=left 时左对齐 + offsetX', () => {
    const anchorRect = rect(100, 200, 50, 20);
    const el = document.createElement('div');
    mockRect(el, { left: 0, top: 0, width: 80, height: 40, bottom: 40, right: 80 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, writable: true });

    const pos = positionNear(anchorRect, el, { align: 'left', offsetX: 8, offsetY: 8 });
    expect(pos.left).toBe(100 + 8);
    expect(pos.top).toBe(220 + 8);
  });

  it('下方放不下时翻到上方', () => {
    const anchorRect = rect(0, 780, 10, 10);
    const el = document.createElement('div');
    mockRect(el, { left: 0, top: 0, width: 50, height: 40, bottom: 40, right: 50 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, writable: true });

    const pos = positionNear(anchorRect, el, { offsetY: 8 });
    expect(pos.top).toBeLessThan(790);
  });

  it('右边界 clamp', () => {
    const anchorRect = rect(980, 0, 10, 10);
    const el = document.createElement('div');
    mockRect(el, { left: 0, top: 0, width: 100, height: 40, bottom: 40, right: 100 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, writable: true });

    const pos = positionNear(anchorRect, el, {});
    expect(pos.left + 100).toBeLessThanOrEqual(1000);
  });
});
