import { describe, it, expect } from 'vitest';
import { TAGS, STORAGE_PREFIX, MAX_NOTE_LEN } from '../../lib/types';

describe('TAGS 常量', () => {
  it('包含 5 个标签', () => {
    expect(Object.keys(TAGS)).toHaveLength(5);
  });

  it('每个标签有 name/color/icon', () => {
    for (const [key, tag] of Object.entries(TAGS)) {
      expect(tag.name).toBeTruthy();
      expect(tag.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(tag.icon).toBeTruthy();
    }
  });

  it('包含 known keys', () => {
    expect(TAGS.important.name).toBe('重点');
    expect(TAGS.question.name).toBe('疑问');
    expect(TAGS.quote.name).toBe('引用');
    expect(TAGS.todo.name).toBe('待办');
    expect(TAGS.custom.name).toBe('自定义');
  });
});

describe('常量', () => {
  it('STORAGE_PREFIX', () => {
    expect(STORAGE_PREFIX).toBe('wa:');
  });
  it('MAX_NOTE_LEN', () => {
    expect(MAX_NOTE_LEN).toBe(500);
  });
});
