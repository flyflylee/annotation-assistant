import type { Annotation } from '../lib/types';
import { formatTime } from '../lib/markdown';
import { TagBadge } from './ui/TagBadge';
import { cancelHideBubble, scheduleHideBubble } from '../stores/ui';

interface BubbleProps {
  annotation: Annotation;
  onEdit: () => void;
}

export function Bubble({ annotation, onEdit }: BubbleProps) {
  return (
    <div
      class="wa-bubble"
      role="dialog"
      aria-label="标注详情"
      onMouseEnter={cancelHideBubble}
      onMouseLeave={() => scheduleHideBubble(300)}
    >
      <TagBadge tag={annotation.tag} />
      {annotation.note ? (
        <div class="wa-bubble-note">{annotation.note}</div>
      ) : (
        <div class="wa-bubble-empty">无评论</div>
      )}
      <div class="wa-bubble-footer">
        <span class="wa-bubble-time">{formatTime(annotation.createdAt)}</span>
        <button
          class="wa-bubble-edit"
          aria-label="编辑评论"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => { e.stopPropagation(); e.preventDefault(); onEdit(); }}
        >
          ✎ 编辑评论
        </button>
      </div>
    </div>
  );
}
