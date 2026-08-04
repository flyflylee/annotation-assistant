import { describe, it, expect, beforeEach } from 'vitest';
import { getAnnotations, setAnnotations, saveAnnotation, updateAnnotation, deleteAnnotation, getAllAnnotations, getAllPages, storageKey } from '../../lib/storage';
import { STORAGE_PREFIX } from '../../lib/types';
import type { Annotation } from '../../lib/types';

function makeAnn(overrides: Partial<Annotation> = {}): Annotation {
  return {
    id: 'wa_test1', url: 'https://example.com/a', domain: 'example.com',
    title: 'A', selectedText: 'text', note: '', tag: null, color: null,
    style: 'underline', createdAt: 1000, updatedAt: 1000,
    selector: { startPath: '/html/body/p', startOffset: 0, endPath: '/html/body/p', endOffset: 4 },
    ...overrides,
  };
}

beforeEach(() => {
  // chrome mock storage 已在 setup.ts afterEach 重置
});

describe('storageKey', () => {
  it('加前缀', () => {
    expect(storageKey('https://x.com')).toBe(STORAGE_PREFIX + 'https://x.com');
  });
});

describe('CRUD', () => {
  it('空 url 返回空数组', async () => {
    expect(await getAnnotations('https://empty.com')).toEqual([]);
  });

  it('save + get', async () => {
    await saveAnnotation(makeAnn());
    const list = await getAnnotations('https://example.com/a');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('wa_test1');
  });

  it('update 改字段 + updatedAt', async () => {
    await saveAnnotation(makeAnn());
    const updated = await updateAnnotation('https://example.com/a', 'wa_test1', { note: 'n' });
    expect(updated?.note).toBe('n');
    expect(updated!.updatedAt).toBeGreaterThan(1000);
  });

  it('update 不存在的 id 返回 null', async () => {
    const r = await updateAnnotation('https://example.com/a', 'nope', { note: 'x' });
    expect(r).toBeNull();
  });

  it('delete', async () => {
    await saveAnnotation(makeAnn());
    await deleteAnnotation('https://example.com/a', 'wa_test1');
    expect(await getAnnotations('https://example.com/a')).toEqual([]);
  });
});

describe('getAllAnnotations', () => {
  it('跨 url 聚合', async () => {
    await saveAnnotation(makeAnn({ id: 'a1', url: 'https://x.com/1' }));
    await saveAnnotation(makeAnn({ id: 'a2', url: 'https://x.com/2', tag: 'important', color: '#ffd83d', note: 'nn' }));
    const all = await getAllAnnotations();
    expect(all).toHaveLength(2);
  });
});

describe('getAllPages', () => {
  it('按 url 去重 + 统计', async () => {
    await saveAnnotation(makeAnn({ id: 'a1', url: 'https://x.com/1', title: 'T1', tag: 'important', note: 'n1' }));
    await saveAnnotation(makeAnn({ id: 'a2', url: 'https://x.com/1', title: 'T1' }));
    await saveAnnotation(makeAnn({ id: 'a3', url: 'https://x.com/2', title: 'T2', updatedAt: 2000 }));
    const pages = await getAllPages();
    expect(pages).toHaveLength(2);
    const p1 = pages.find(p => p.url === 'https://x.com/1')!;
    expect(p1.count).toBe(2);
    expect(p1.tagCount).toBe(1);
    expect(p1.noteCount).toBe(1);
  });

  it('按 lastAt 倒序', async () => {
    await saveAnnotation(makeAnn({ id: 'a1', url: 'https://x.com/old', updatedAt: 100 }));
    await saveAnnotation(makeAnn({ id: 'a2', url: 'https://x.com/new', updatedAt: 999 }));
    const pages = await getAllPages();
    expect(pages[0].url).toBe('https://x.com/new');
  });
});
