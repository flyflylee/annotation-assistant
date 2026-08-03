import { describe, it, expect, vi, beforeAll } from 'vitest';
import { createAnnotation, unwrapMark } from '../../lib/annotation';

beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
});

describe('createAnnotation', () => {
  it('有 tag 时 style=highlight,color 来自 tag', () => {
    const ann = createAnnotation({
      tag: 'important',
      selectedText: 'hello',
      url: 'https://x.com',
      domain: 'x.com',
      title: 'T',
      selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 5 },
    });
    expect(ann.tag).toBe('important');
    expect(ann.style).toBe('highlight');
    expect(ann.color).toBe('#ffd83d');
    expect(ann.note).toBe('');
    expect(ann.id).toMatch(/^wa_/);
  });

  it('无 tag 时 style=underline,color=null', () => {
    const ann = createAnnotation({
      tag: null,
      selectedText: 'hello',
      url: 'https://x.com',
      domain: 'x.com',
      title: 'T',
      selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 5 },
    });
    expect(ann.tag).toBeNull();
    expect(ann.style).toBe('underline');
    expect(ann.color).toBeNull();
  });
});

describe('unwrapMark', () => {
  it('把 mark 的子节点提升回父节点并移除 mark', () => {
    document.body.innerHTML = '<div><mark id="m">text</mark></div>';
    const mark = document.getElementById('m')!;
    const parent = mark.parentNode!;
    unwrapMark(mark);
    expect(parent.contains(mark)).toBe(false);
    expect(parent.textContent).toBe('text');
  });
});
