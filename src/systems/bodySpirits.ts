import { LIMITS } from '../config/limits';
import { consumeBudget, type Budget } from './rateLimit';

/** 方印前边从玩家处起，长宽均为size；敌人圆与旋转矩形做精确相交。 */
export function inStamp(x: number, y: number, angle: number, size: number, tx: number, ty: number, radius: number): boolean {
  const dx = tx - x, dy = ty - y, c = Math.cos(angle), s = Math.sin(angle);
  const forward = dx * c + dy * s, side = -dx * s + dy * c;
  const a = Math.max(0, -forward, forward - size), b = Math.max(0, Math.abs(side) - size / 2);
  return a * a + b * b <= radius * radius;
}

export function consumeAweBurst(budget: Budget, now: number): boolean { return consumeBudget(budget, now, LIMITS.maxAweBurstsPerSec); }

export function stampCorners(angle: number, size: number): { x: number; y: number }[] {
  return [[0, -size / 2], [size, -size / 2], [size, size / 2], [0, size / 2]].map(([x, y]) =>
    ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) }));
}
