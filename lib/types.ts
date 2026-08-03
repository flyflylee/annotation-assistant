export type TagKey = 'important' | 'question' | 'quote' | 'todo' | 'custom';

export interface TagConfig {
  name: string;
  color: string;
  icon: string;
}

export const TAGS: Record<TagKey, TagConfig> = {
  important: { name: '重点', color: '#ffd83d', icon: '★' },
  question:  { name: '疑问', color: '#ff9eb5', icon: '?' },
  quote:     { name: '引用', color: '#a8d8ff', icon: '❝' },
  todo:      { name: '待办', color: '#b8e986', icon: '✓' },
  custom:    { name: '自定义', color: '#d4b8ff', icon: '✦' },
};

export const STORAGE_PREFIX = 'wa:';
export const MAX_NOTE_LEN = 500;

export type HighlightStyle = 'highlight' | 'underline';

export interface AnnotationSelector {
  startPath: string;
  startOffset: number;
  endPath: string;
  endOffset: number;
}

export interface Annotation {
  id: string;
  url: string;
  domain: string;
  title: string;
  selectedText: string;
  note: string;
  tag: TagKey | null;
  color: string | null;
  style: HighlightStyle;
  createdAt: number;
  updatedAt: number;
  selector: AnnotationSelector;
}

export interface PageInfo {
  url: string;
  domain: string;
  title: string;
  count: number;
  tagCount: number;
  noteCount: number;
  lastAt: number;
}
