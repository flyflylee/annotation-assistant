import { useState, useRef, useEffect } from 'preact/hooks';
import { Button } from './ui/Button';
import { MAX_NOTE_LEN } from '../lib/types';

interface CommentEditorProps {
  initialNote: string;
  hasTag: boolean;
  onSave: (note: string) => void;
  onCancel: () => void;
  onDelete: () => void;
}

export function CommentEditor({ initialNote, hasTag, onSave, onCancel, onDelete }: CommentEditorProps) {
  const [note, setNote] = useState(initialNote);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 挂载后自动聚焦(U5)
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  function handleSave() {
    if (!note && !hasTag) {
      onDelete();
      return;
    }
    onSave(note);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSave();
    }
  }

  return (
    <div class="wa-toolbar wa-comment-editor" role="dialog" aria-label="评论编辑">
      <div class="wa-toolbar-note" style={{ borderTop: 'none', paddingTop: 0 }}>
        <textarea
          ref={textareaRef}
          class="wa-note-input"
          value={note}
          placeholder="输入评论..."
          maxLength={MAX_NOTE_LEN}
          onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
          onKeyDown={handleKeyDown}
        />
        <div class="wa-note-actions">
          <Button onMouseDown={(e) => e.preventDefault()} onClick={onCancel}>取消</Button>
          <Button variant="primary" onMouseDown={(e) => e.preventDefault()} onClick={handleSave}>保存</Button>
        </div>
      </div>
    </div>
  );
}
