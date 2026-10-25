import { BRANCH_PARAMS } from '../data/branches';
import { LIMITS } from '../config/limits';
import { segmentDistanceSq } from './geometry';
import type { Vec2 } from './vec';

export interface TrailPoint extends Vec2 { atMs: number }

export function appendTrailPoint<T extends TrailPoint>(points: readonly T[], point: T): T[] {
  return [...points, point].slice(-LIMITS.maxPoisonTrails);
}

export function poisonTrailRadius(ageMs: number, nascent: boolean): number {
  const b = BRANCH_PARAMS.poison_trail;
  return b.radius + (nascent ? Math.max(0, Math.min(b.lifetimeMs, ageMs)) * b.growthPerSec / 1000 : 0);
}

function crossing(a: Vec2, z: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const ax = z.x - a.x, ay = z.y - a.y, bx = d.x - c.x, by = d.y - c.y;
  const determinant = ax * by - ay * bx;
  if (Math.abs(determinant) < 1e-9) return null;
  const dx = c.x - a.x, dy = c.y - a.y;
  const t = (dx * by - dy * bx) / determinant, u = (dx * ay - dy * ax) / determinant;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + t * ax, y: a.y + t * ay } : null;
}

function area(points: readonly Vec2[]): number {
  return Math.abs(points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length]; return sum + p.x * q.y - p.y * q.x;
  }, 0)) / 2;
}

/** 不把原地抖动或共线折返当作围成区域；历史点始终受30段容量约束。 */
export function poisonTrailLoop(history: readonly TrailPoint[], point: TrailPoint): Vec2[] | null {
  const points = history.slice(-LIMITS.maxPoisonTrails), b = BRANCH_PARAMS.poison_trail;
  if (points.length < 3) return null;
  const last = points.at(-1)!;
  for (let i = points.length - 3; i >= 0; i--) {
    if (point.atMs - points[i].atMs < b.loopAgeMs) continue;
    const at = crossing(last, point, points[i], points[i + 1]);
    const polygon = at ? [at, ...points.slice(i + 1)] : null;
    if (polygon && area(polygon) > 1e-6) return polygon;
  }
  for (let i = points.length - 3; i >= 0; i--) {
    if (point.atMs - points[i].atMs < b.loopAgeMs || Math.hypot(point.x - points[i].x, point.y - points[i].y) > b.closeDistance) continue;
    const polygon = [...points.slice(i), point];
    if (area(polygon) > 1e-6) return polygon;
  }
  return null;
}

export function inPoisonMud(polygon: readonly Vec2[], x: number, y: number, radius = 0): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i];
    if (segmentDistanceSq(a.x, a.y, b.x, b.y, x, y) <= radius * radius) return true;
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function reservePoisonMud<T>(muds: T[]): T | undefined {
  return muds.length >= LIMITS.maxPoisonMudPits ? muds.shift() : undefined;
}
