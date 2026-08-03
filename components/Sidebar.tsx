import type { Annotation } from '../lib/types';
import { TAGS } from '../lib/types';
import { formatTime } from '../lib/markdown';

interface SidebarProps {
  annotations: Annotation[];
  onClose: () => void;
  onJump: (id: string) => void;
}

export function Sidebar({ annotations, onClose, onJump }: SidebarProps) {
  const sorted = [...annotations].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div class="wa-sidebar" role="dialog" aria-label="本页标注列表">
      <div class="wa-sidebar-header">
        <h3 class="wa-sidebar-title">本页标注</h3>
        <button class="wa-sidebar-close" aria-label="关闭侧边栏" onClick={onClose}>×</button>
      </div>
      <div class="wa-sidebar-list">
        {sorted.length === 0 ? (
          <div class="wa-sidebar-empty">本页还没有标注{'\n'}选中文字后点击标签即可添加</div>
        ) : (
          sorted.map(ann => {
            const cfg = ann.tag ? TAGS[ann.tag] : null;
            return (
              <div key={ann.id} class="wa-sidebar-item" onClick={() => onJump(ann.id)}>
                <p class="wa-sidebar-item-text">{ann.selectedText}</p>
                <div class="wa-sidebar-item-meta">
                  {cfg && <span class="wa-dot" style={{ background: ann.color }} />}
                  <span>{cfg?.name || '评论'}</span>
                  <span>·</span>
                  <span>{formatTime(ann.createdAt)}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
