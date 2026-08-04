import { describe, it, expect, vi, beforeAll } from 'vitest';
import { exportAsJSON, exportAsMarkdown, makeFilename, formatTime } from '../../lib/markdown';
import type { Annotation } from '../../lib/types';

beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
});

function makeAnn(overrides: Partial<Annotation> = {}): Annotation {
  return {
    id: 'wa_1', url: 'https://example.com/a', domain: 'example.com',
    title: '文章A', selectedText: '高亮文字', note: '评论内容',
    tag: 'important', color: '#ffd83d', style: 'highlight',
    createdAt: 1700000000000, updatedAt: 1700000000000,
    selector: { startPath: '/html/body/p', startOffset: 0, endPath: '/html/body/p', endOffset: 4 },
    ...overrides,
  };
}

describe('formatTime', () => {
  it('格式化为 YYYY-MM-DD HH:mm', () => {
    const s = formatTime(1700000000000);
    expect(s).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  });
});

describe('makeFilename', () => {
  it('生成安全文件名', () => {
    const name = makeFilename('文章/标题', 'md');
    expect(name).toMatch(/^web-annotator-/);
    expect(name).toMatch(/\.md$/);
    expect(name).not.toContain('/');
  });
});

describe('exportAsJSON', () => {
  it('包含 meta 和 annotations', () => {
    const json = exportAsJSON([makeAnn()]);
    const parsed = JSON.parse(json);
    expect(parsed.meta.total).toBe(1);
    expect(parsed.meta.version).toBe('1.0.0');
    expect(parsed.annotations).toHaveLength(1);
    expect(parsed.meta.tagStats.important).toBe(1);
  });
});

describe('exportAsMarkdown', () => {
  it('含标题、目录、详情', () => {
    const md = exportAsMarkdown([makeAnn()]);
    expect(md).toContain('# 网页标注导出');
    expect(md).toContain('## 目录');
    expect(md).toContain('文章A');
    expect(md).toContain('高亮文字');
    expect(md).toContain('💬 评论内容');
  });

  it('空数组仍能生成(标题部分)', () => {
    const md = exportAsMarkdown([]);
    expect(md).toContain('# 网页标注导出');
    expect(md).toContain('共 0 条标注');
  });
});
