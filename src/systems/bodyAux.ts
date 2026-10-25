import type { DebuffApply } from '../data/types';
import type { EnemyRank } from './debuffs';

/** 每帧至多刷新一次，长帧不积累无上限的护盾补发。初次就绪。 */
export function stepShieldTimer(remainingMs: number, dtMs: number, intervalMs: number): { remainingMs: number; refresh: boolean } {
  const remaining = remainingMs - Math.max(0, dtMs);
  return remaining > 0 ? { remainingMs: remaining, refresh: false } : { remainingMs: intervalMs, refresh: true };
}

export function shieldBroken(before: number, after: number): boolean {
  return before > 0 && after <= 0;
}

/** 仅本功法回复翻倍，不翻倍基础、路线或其他功法。40% 恰好相等时不生效。 */
export function conditionalRegen(total: number, own: number, hp: number, maxHp: number, threshold: number, multiplier: number): number {
  return total + (hp > 0 && hp < maxHp * threshold ? own * (multiplier - 1) : 0);
}

/** 首领减速先减半，再由统一减益入口按等级封顶；不改变其他减益。 */
export function auraDebuff(debuff: DebuffApply, rank: EnemyRank, bossSlowMul: number): DebuffApply {
  return rank === 'boss' && debuff.slowPct !== undefined ? { ...debuff, slowPct: debuff.slowPct * bossSlowMul } : debuff;
}

/** 把本帧位移钳制到剩余射程，尽头爆炸永远在准确的 260px 处。 */
export function waveStep(travelled: number, range: number, speed: number, dtSec: number): { distance: number; ended: boolean } {
  const left = Math.max(0, range - travelled);
  const distance = Math.min(left, Math.max(0, speed * dtSec));
  return { distance, ended: distance >= left };
}
