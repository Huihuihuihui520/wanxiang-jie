import { distanceSq, type Vec2 } from './vec';

/** 在圆周上按相位均匀排列环绕物。数量为零时返回空数组。 */
export function orbitPositions(cx: number, cy: number, count: number, radius: number, phase: number): Vec2[] {
  const positions: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const angle = phase + (i * Math.PI * 2) / count;
    positions.push({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  }
  return positions;
}

/** 圆与目标圆相交，包含相切。 */
export function inCircle(cx: number, cy: number, radius: number, tx: number, ty: number, targetRadius: number): boolean {
  return distanceSq(cx, cy, tx, ty) <= (radius + targetRadius) ** 2;
}

/** 扇形近似判定：径向包含目标半径，角度按圆心计算，并归一化到 [-π, π]。 */
export function inSector(
  px: number,
  py: number,
  dirAngle: number,
  arcRad: number,
  range: number,
  tx: number,
  ty: number,
  targetRadius: number,
): boolean {
  if (!inCircle(px, py, range, tx, ty, targetRadius)) return false;
  if (tx === px && ty === py) return true;
  const delta = Math.atan2(ty - py, tx - px) - dirAngle;
  return Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) <= arcRad / 2;
}

/** 点到线段的距离平方 */
export function segmentDistanceSq(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return distanceSq(ax + dx * t, ay + dy * t, px, py);
}

/** 点到线段的距离平方（参数顺序：点 p, 端点 a, 端点 b） */
export function distPointToSegmentSq(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  return segmentDistanceSq(ax, ay, bx, by, px, py);
}

/** 圆形目标是否与“半宽为 halfWidth 的线段”相交 */
export function onSegment(
  ax: number, ay: number, bx: number, by: number, halfWidth: number, tx: number, ty: number, targetRadius: number,
): boolean {
  return segmentDistanceSq(ax, ay, bx, by, tx, ty) <= (halfWidth + targetRadius) ** 2;
}

/** 在候选点中找出 radius 内邻居最多的点（最密集的敌群）；没有候选时返回 null */
export function densestPoint<T extends Vec2>(candidates: readonly T[], radius: number): T | null {
  let best: T | null = null;
  let bestCount = -1;
  const r2 = radius * radius;
  for (const c of candidates) {
    let count = 0;
    for (const o of candidates) if (distanceSq(c.x, c.y, o.x, o.y) <= r2) count++;
    if (count > bestCount) {
      bestCount = count;
      best = c;
    }
  }
  return best;
}
