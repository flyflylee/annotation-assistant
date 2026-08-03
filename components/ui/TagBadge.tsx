import { TAGS, type TagKey } from '../../lib/types';

interface TagBadgeProps {
  tag: TagKey | null;
}

export function TagBadge({ tag }: TagBadgeProps) {
  if (!tag) return null;
  const cfg = TAGS[tag];
  return (
    <span class={`wa-tag-badge wa-tag-${tag}`} style={{ backgroundColor: cfg.color }}>
      {cfg.icon} {cfg.name}
    </span>
  );
}
