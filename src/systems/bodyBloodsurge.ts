import { LIMITS } from '../config/limits';
import { BRANCH_PARAMS } from '../data/branches';

export type BloodsurgeMode = 'high' | 'low' | 'neutral';

/** 恰好50%不属于“高于”或“低于”；一次出手锁定一次模式，不能被命中回复翻转。 */
export function bloodsurgeMode(hp: number, maxHp: number): BloodsurgeMode {
  const threshold = maxHp * BRANCH_PARAMS.body_bloodsurge.threshold;
  return hp > threshold ? 'high' : hp < threshold ? 'low' : 'neutral';
}

export function bloodsurgeHeal(used: number): number {
  return Math.min(BRANCH_PARAMS.body_bloodsurge.healPerHit,
    Math.max(0, LIMITS.maxBloodsurgeHealPerPunch - Math.max(0, used)));
}
