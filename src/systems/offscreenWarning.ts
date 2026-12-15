// 屏外敌方「危」字预警指示器边缘交点计算（纯函数，不依赖 Phaser）

export interface ViewportRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface OffscreenWarningPoint {
  readonly screenX: number;
  readonly screenY: number;
  readonly angleRad: number;
}

/**
 * 若目标点在当前世界视口内则返回 null；
 * 若在视口外，则沿视口中心指向目标的射线，求与屏幕安全边框的交点及朝向角。
 */
export function computeOffscreenIndicator(
  targetX: number,
  targetY: number,
  view: ViewportRect,
  screenWidth: number,
  screenHeight: number,
  margin = 28,
  topInset = 108,
): OffscreenWarningPoint | null {
  if (targetX >= view.left && targetX <= view.right && targetY >= view.top && targetY <= view.bottom) {
    return null;
  }

  const cx = (view.left + view.right) * 0.5;
  const cy = (view.top + view.bottom) * 0.5;
  const dx = targetX - cx;
  const dy = targetY - cy;
  if (dx === 0 && dy === 0) return null;

  const minX = margin;
  const maxX = screenWidth - margin;
  const minY = Math.max(margin, topInset);
  const maxY = screenHeight - margin;
  const sx0 = screenWidth * 0.5;
  const sy0 = screenHeight * 0.5;

  let t = Number.POSITIVE_INFINITY;
  if (dx > 0) t = Math.min(t, (maxX - sx0) / dx);
  else if (dx < 0) t = Math.min(t, (minX - sx0) / dx);

  if (dy > 0) t = Math.min(t, (maxY - sy0) / dy);
  else if (dy < 0) t = Math.min(t, (minY - sy0) / dy);

  if (!Number.isFinite(t) || t < 0) return null;

  return {
    screenX: sx0 + t * dx,
    screenY: sy0 + t * dy,
    angleRad: Math.atan2(dy, dx),
  };
}
