import { describe, it, expect, vi, beforeEach } from 'vitest';
import { annotations, currentRange, loadAnnotations, addAnnotation, patchAnnotation, removeAnnotation, __resetAnnotationsStore } from '../../stores/annotations';
import type { Annotation } from '../../lib/types';

vi.mock('../../lib/storage', () => ({
  getAnnotations: vi.fn(async () => []),
  setAnnotations: vi.fn(async () => {}),
  saveAnnotation: vi.fn(async (a: Annotation) => a),
  updateAnnotation: vi.fn(async (_url: string, _id: string, patch: Partial<Annotation>) => ({}) as Annotation),
  deleteAnnotation: vi.fn(async () => []),
}));

function makeAnn(id: string): Annotation {
  return {
    id, url: 'https://x.com', domain: 'x.com', title: 'T',
    selectedText: 'text', note: '', tag: null, color: null,
    style: 'underline', createdAt: 1, updatedAt: 1,
    selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 4 },
  };
}

beforeEach(() => {
  __resetAnnotationsStore();
});

describe('annotations store', () => {
  it('初始为空数组', () => {
    expect(annotations.value).toEqual([]);
  });

  it('addAnnotation 追加', async () => {
    await addAnnotation(makeAnn('a1'));
    expect(annotations.value).toHaveLength(1);
  });

  it('patchAnnotation 更新字段', async () => {
    await addAnnotation(makeAnn('a1'));
    await patchAnnotation('a1', { note: 'new' });
    expect(annotations.value[0].note).toBe('new');
  });

  it('removeAnnotation 删除', async () => {
    await addAnnotation(makeAnn('a1'));
    await removeAnnotation('a1');
    expect(annotations.value).toEqual([]);
  });

  it('currentRange 初始为 null', () => {
    expect(currentRange.value).toBeNull();
  });
});
