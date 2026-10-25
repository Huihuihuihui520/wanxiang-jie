import { LIMITS } from '../config/limits';
import { BRANCH_PARAMS } from '../data/branches';
import type { EnemyRank } from './debuffs';

export function swordBounceCount(requested: number): number {
  return Math.min(LIMITS.maxBounces, Math.max(0, Math.floor(requested)));
}

export function soloSwordTarget(aliveCount: number, rank: EnemyRank, hits: number): boolean {
  return aliveCount === 1 && rank !== 'normal' && hits < LIMITS.maxSwordVolleyHits;
}
export function swordReturnReady(firstHitAtMs: number, nowMs: number): boolean {
  return nowMs - firstHitAtMs >= BRANCH_PARAMS.sword_chain_return.intervalMs;
}

export function swordVolleyPlan(count: number, cast: number, nascent: boolean): { count: number; curtain: boolean } {
  const b = BRANCH_PARAMS.sword_volley;
  const curtain = nascent && cast % b.curtainEvery === 0;
  return { count: Math.min(LIMITS.maxSwordVolley, Math.max(0, count) + (curtain ? b.curtainCountAdd : 0)), curtain };
}

export function parallelOffsets(count: number, spacing: number): number[] {
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * spacing);
}

/** 新实体进入有界集合，超额时明确交还最旧项以处理其消散逻辑。 */
export function appendSwordEntity<T>(entries: readonly T[], entry: T, cap: number): { entries: T[]; removed?: T } {
  return entries.length >= cap ? { entries: [...entries.slice(1), entry], removed: entries[0] }
    : { entries: [...entries, entry] };
}

export function chargeSwordSouls(hits: number, nascent: boolean): number {
  const b = BRANCH_PARAMS.sword_follow;
  return Math.min(nascent ? b.nascentHits : b.hits, hits + 1);
}

export function swordSoulCount(nascent: boolean, requested: number = nascent ? BRANCH_PARAMS.sword_follow.nascentSouls : BRANCH_PARAMS.sword_follow.souls): number {
  return Math.min(LIMITS.maxSwordSouls, Math.max(0, requested));
}
