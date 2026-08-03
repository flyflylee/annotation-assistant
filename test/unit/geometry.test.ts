import { describe, it, expect } from 'vitest';
import { positionNear } from '../../lib/geometry';

// mock getBoundingClientRect
function mockRect(el: HTMLElement, rect: { left: number; top: number; width: number; height: number; bottom: number; right: number }) {
  el.getBoundingClientRect = () => rect as DOMRect;
}

describe('positionNear', () => {
  it('默认放在锚点下方 + offset', () => {
    const anchor = document.createElement('div');
    const el = document.createElement('div');
    mockRect(anchor, { left: 100, top: 200, width: 50, height: 20, bottom: 220, right: 150 });
    mockRect(el, { left: 0, top: 0, width: 80, height: 40, bottom: 40, right: 80 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, writable: true });

    const pos = positionNear(anchor, el, { offsetX: 8, offsetY: 8 });
    expect(pos.left).toBe(100 + 8);
    expect(pos.top).toBe(220 + 8);
  });

  it('下方放不下时翻到上方', () => {
    const anchor = document.createElement('div');
    const el = document.createElement('div');
    mockRect(anchor, { left: 0, top: 780, width: 10, height: 10, bottom: 790, right: 10 });
    mockRect(el, { left: 0, top: 0, width: 50, height: 40, bottom: 40, right: 50 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, writable: true });

    const pos = positionNear(anchor, el, { offsetY: 8 });
    expect(pos.top).toBeLessThan(790);
  });

  it('右边界 clamp', () => {
    const anchor = document.createElement('div');
    const el = document.createElement('div');
    mockRect(anchor, { left: 980, top: 0, width: 10, height: 10, bottom: 10, right: 990 });
    mockRect(el, { left: 0, top: 0, width: 100, height: 40, bottom: 40, right: 100 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, writable: true });

    const pos = positionNear(anchor, el, {});
    expect(pos.left + 100).toBeLessThanOrEqual(1000);
  });
});
