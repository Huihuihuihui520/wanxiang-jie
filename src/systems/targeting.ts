// 索敌规则

import { distanceSq, type Vec2 } from './vec';

/** 在 maxRange 内找到离 (x, y) 最近的目标，没有则返回 null */
export function findNearest<T extends Vec2>(x: number, y: number, candidates: Iterable<T>, maxRange: number): T | null {
  let best: T | null = null;
  let bestDist = maxRange * maxRange;
  for (const c of candidates) {
    const d = distanceSq(x, y, c.x, c.y);
    if (d <= bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

/** 多发投射物围绕中心方向对称散开的角度 */
export function spreadAngles(baseAngle: number, count: number, spread: number): number[] {
  const angles: number[] = [];
  for (let i = 0; i < count; i++) {
    angles.push(baseAngle + (i - (count - 1) / 2) * spread);
  }
  return angles;
}

/** 弹射目标：maxRange 内离 (x, y) 最近、且不在 excluded 中的目标 */
export function findBounceTarget<T extends Vec2 & { id: number }>(
  x: number, y: number, candidates: Iterable<T>, maxRange: number, excluded: ReadonlySet<number>,
): T | null {
  let best: T | null = null;
  let bestDist = maxRange * maxRange;
  for (const c of candidates) {
    if (excluded.has(c.id)) continue;
    const d = distanceSq(x, y, c.x, c.y);
    if (d <= bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}
