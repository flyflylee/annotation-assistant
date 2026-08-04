// 锚点的几何信息(来自 Range.getBoundingClientRect() 或 Element.getBoundingClientRect())
export interface AnchorRect {
  left: number;
  top: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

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

// 把浮层 el 放在锚点 rect 附近(默认下方居中),自动处理边界和翻转。
// 视口坐标系(配合 position: fixed 使用,无需加 scrollX/Y)。
export function positionNear(
  anchorRect: AnchorRect,
  el: Element,
  options: PositionOptions = {}
): Position {
  const { offsetX = 8, offsetY = 8, align = 'center', margin = 8 } = options;
  const elRect = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = align === 'center'
    ? anchorRect.left + (anchorRect.width / 2) - (elRect.width / 2)
    : anchorRect.left + offsetX;
  let top = anchorRect.bottom + offsetY;

  // clamp:left 是浮层左边界的视口坐标,必须保证浮层整体在视口内
  const maxLeft = vw - elRect.width - margin;
  if (left > maxLeft) left = maxLeft;
  if (left < margin) left = margin;

  if (top + elRect.height > vh - margin) {
    top = anchorRect.top - elRect.height - offsetY;
  }

  return { left, top };
}
