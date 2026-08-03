export interface PositionOptions {
  offsetX?: number;
  offsetY?: number;
  align?: 'left' | 'center';
  margin?: number;
}

export interface Position {
  left: number;
  top: number;
}

export function positionNear(
  anchor: Element,
  el: Element,
  options: PositionOptions = {}
): Position {
  const { offsetX = 8, offsetY = 8, align = 'left', margin = 8 } = options;
  const anchorRect = anchor.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = align === 'center'
    ? anchorRect.left + (anchorRect.width / 2) - (elRect.width / 2)
    : anchorRect.left + offsetX;
  let top = anchorRect.bottom + offsetY;

  const maxLeft = vw - elRect.width - margin;
  if (left > maxLeft) left = maxLeft;
  if (left < margin) left = margin;

  if (top + elRect.height > vh - margin) {
    top = anchorRect.top - elRect.height - offsetY;
  }

  return { left, top };
}
