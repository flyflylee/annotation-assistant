import { useState } from 'preact/hooks';
import type { Annotation } from '../lib/types';

interface ContextMenuProps {
  annotation: Annotation;
  onEdit: () => void;
  onChangeTag: () => void;
  onCopy: () => void;
  onRemoveTag: () => void;
  onRemoveNote: () => void;
  onDelete: () => void;
}

type ConfirmState = 'none' | 'tag' | 'note';

export function ContextMenu({ annotation, onEdit, onChangeTag, onCopy, onRemoveTag, onRemoveNote }: ContextMenuProps) {
  const [confirm, setConfirm] = useState<ConfirmState>('none');
  const hasTag = !!annotation.tag;
  const hasNote = !!annotation.note;

  return (
    <div class="wa-context-menu" role="menu" aria-label="标注操作">
      <button class="wa-menu-item" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onEdit(); }}>
        {hasNote ? '✎ 编辑评论' : '✎ 添加评论'}
      </button>
      <button class="wa-menu-item" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onChangeTag(); }}>
        {hasTag ? '🏷 修改标签' : '🏷 添加标签'}
      </button>
      <button class="wa-menu-item" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onCopy(); }}>
        ⧉ 复制文本
      </button>

      {hasTag && (
        confirm === 'tag' ? (
          <button class="wa-menu-item wa-menu-danger wa-menu-confirm" role="menuitem" onClick={(e) => { e.stopPropagation(); onRemoveTag(); setConfirm('none'); }}>
            ⚠ 确认删除标注?
          </button>
        ) : (
          <button class="wa-menu-item wa-menu-danger" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); setConfirm('tag'); }}>
            🗑 删除标注
          </button>
        )
      )}

      {hasNote && (
        confirm === 'note' ? (
          <button class="wa-menu-item wa-menu-danger wa-menu-confirm" role="menuitem" onClick={(e) => { e.stopPropagation(); onRemoveNote(); setConfirm('none'); }}>
            ⚠ 确认删除评论?
          </button>
        ) : (
          <button class="wa-menu-item wa-menu-danger" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); setConfirm('note'); }}>
            🗑 删除评论
          </button>
        )
      )}
    </div>
  );
}
