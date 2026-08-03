import { TAGS, type TagKey } from '../lib/types';

interface ToolbarProps {
  onSelectTag: (tag: TagKey) => void;
  onStartComment: () => void;
}

export function Toolbar({ onSelectTag, onStartComment }: ToolbarProps) {
  return (
    <div class="wa-toolbar" role="dialog" aria-label="标注工具栏">
      <div class="wa-toolbar-tags">
        {(Object.entries(TAGS) as [TagKey, (typeof TAGS)[TagKey]][]).map(([key, tag]) => (
          <button
            key={key}
            class={`wa-tag-btn wa-tag-${key}`}
            data-tag={key}
            aria-label={`标注为${tag.name}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => { e.stopPropagation(); onSelectTag(key); }}
          >
            <span class="wa-tag-dot" style={{ background: tag.color }} />
            {tag.name}
          </button>
        ))}
      </div>
      <button
        class="wa-btn wa-btn-comment wa-btn-block"
        aria-label="写评论"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => { e.stopPropagation(); onStartComment(); }}
      >
        💬 写评论
      </button>
    </div>
  );
}
