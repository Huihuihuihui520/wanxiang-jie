import type { Vec2 } from './vec';

export interface CompassView extends Vec2 { width: number; height: number }
export interface CompassArrow extends Vec2 { angle: number }

/** 从视野中心向目标投射，与内缩矩形求交，返回相对视野左上角的坐标。 */
export function compassArrow(view: CompassView, target: Vec2, margin: number): CompassArrow | null {
  if (target.x >= view.x && target.x <= view.x + view.width
    && target.y >= view.y && target.y <= view.y + view.height) return null;
  const cx = view.width / 2;
  const cy = view.height / 2;
  const dx = target.x - view.x - cx;
  const dy = target.y - view.y - cy;
  if (dx === 0 && dy === 0) return null;
  const halfWidth = Math.max(0, cx - Math.max(0, margin));
  const halfHeight = Math.max(0, cy - Math.max(0, margin));
  const scale = Math.min(dx === 0 ? Infinity : halfWidth / Math.abs(dx),
    dy === 0 ? Infinity : halfHeight / Math.abs(dy));
  return { x: cx + dx * scale, y: cy + dy * scale, angle: Math.atan2(dy, dx) };
}
