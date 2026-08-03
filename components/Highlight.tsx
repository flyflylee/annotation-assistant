import type { Annotation } from '../lib/types';

interface HighlightAttrs {
  'data-id': string;
  'data-tag'?: string;
  class: string;
  style?: string;
}

// 高亮元素的属性计算(状态→样式投影)
export function getHighlightAttrs(annotation: Annotation): HighlightAttrs {
  const hasTag = !!annotation.tag;
  const attrs: HighlightAttrs = {
    'data-id': annotation.id,
    class: hasTag ? 'wa-highlight' : 'wa-highlight wa-underline',
  };
  if (annotation.tag) {
    attrs['data-tag'] = annotation.tag;
    attrs.style = `background-color: ${annotation.color}`;
  }
  return attrs;
}

// Highlight 组件本身不直接渲染(高亮在 light DOM,由 content/host 操作)
export function Highlight() {
  return null;
}
