import { LIMITS } from '../config/limits';
import type { Vec2 } from './vec';
import type { PoisonState } from './poison';

export function swarmTarget<T extends Vec2 & { poison: { stacks: number; ms: number } }>(at: Vec2, enemies: readonly T[]): T | null {
  let best: T | null = null, stacks = -1, distance = Infinity;
  for (const e of enemies) {
    const count = e.poison.ms > 0 ? e.poison.stacks : 0, d = (e.x - at.x) ** 2 + (e.y - at.y) ** 2;
    if (count > stacks || (count === stacks && d < distance)) { best = e; stacks = count; distance = d; }
  }
  return best;
}
export function crawl(at: Vec2, target: Vec2, speed: number, dtMs: number): Vec2 {
  const dx = target.x - at.x, dy = target.y - at.y, distance = Math.hypot(dx, dy);
  const step = Math.min(distance, speed * Math.max(0, dtMs) / 1000);
  return distance ? { x: at.x + dx / distance * step, y: at.y + dy / distance * step } : { ...at };
}
export function canMergeClouds(mothers: number, eitherMother: boolean): boolean { return eitherMother || mothers < LIMITS.maxMotherClouds; }
export function reservePoisonPearl<T>(pearls: T[]): T | undefined { return pearls.length >= LIMITS.maxPoisonPearls ? pearls.shift() : undefined; }
export function dewQueue<T>(queue: readonly T[], item: T): T[] { return [...queue, item].slice(-LIMITS.maxPoisonPearls); }
export function refreshedPoisonMs(poison: Readonly<PoisonState>, duration: number): number {
  return poison.stacks > 0 && poison.ms > 0 ? Math.max(poison.ms, duration) : poison.ms;
}
