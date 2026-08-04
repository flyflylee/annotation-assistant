import { TAGS, type TagKey } from '../lib/types';

interface TagSelectorProps {
  currentTag: TagKey | null;
  onSelect: (tag: TagKey) => void;
  onRemove: () => void;
}

export function TagSelector({ currentTag, onSelect, onRemove }: TagSelectorProps) {
  return (
    <div class="wa-context-menu wa-tag-selector" role="menu" aria-label="选择标签">
      {(Object.entries(TAGS) as [TagKey, (typeof TAGS)[TagKey]][]).map(([key, tag]) => (
        <button
          key={key}
          class="wa-menu-item wa-tag-option"
          data-tag={key}
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => { e.stopPropagation(); onSelect(key); }}
        >
          <span class="wa-tag-dot" style={{ background: tag.color }} />
          {tag.name}
        </button>
      ))}
      {currentTag && (
        <button
          class="wa-menu-item wa-menu-danger"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => { e.stopPropagation(); onRemove(); }}
        >
          ✕ 移除标签
        </button>
      )}
    </div>
  );
}
