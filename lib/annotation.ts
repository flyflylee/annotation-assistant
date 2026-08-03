import { TAGS, type Annotation, type AnnotationSelector, type TagKey } from './types';

export function genId(): string {
  return 'wa_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

interface CreateAnnotationInput {
  tag: TagKey | null;
  selectedText: string;
  note?: string;
  url: string;
  domain: string;
  title: string;
  selector: AnnotationSelector;
}

export function createAnnotation(input: CreateAnnotationInput): Annotation {
  const hasTag = !!input.tag;
  const tagConfig = hasTag ? TAGS[input.tag as TagKey] : null;
  const now = Date.now();
  return {
    id: genId(),
    url: input.url,
    domain: input.domain,
    title: input.title,
    selectedText: input.selectedText,
    note: input.note || '',
    tag: hasTag ? input.tag : null,
    color: hasTag ? tagConfig!.color : null,
    style: hasTag ? 'highlight' : 'underline',
    createdAt: now,
    updatedAt: now,
    selector: input.selector,
  };
}

// 把 mark 的子节点提升回父节点,然后移除 mark(消除 4 处重复逻辑)
export function unwrapMark(mark: Element): void {
  const parent = mark.parentNode;
  if (!parent) return;
  while (mark.firstChild) {
    parent.insertBefore(mark.firstChild, mark);
  }
  parent.removeChild(mark);
  parent.normalize();
}
