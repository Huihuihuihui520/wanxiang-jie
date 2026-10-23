// 由初始属性与顿悟层数计算主角当前属性

import type { InsightOption } from '../data/insights';
import type { InsightStacks } from './insight';

export interface BaseStats {
  maxHp: number;
  moveSpeed: number;
  pickupRadius: number;
}

export interface PlayerStats {
  maxHp: number;
  moveSpeed: number;
  pickupRadius: number;
  /** 伤害倍率 */
  damageMul: number;
  /** 冷却倍率（越小越快） */
  cooldownMul: number;
  /** 青罡竹剑等级 1~maxSwordLevel */
  swordLevel: number;
}

export function computeStats(
  base: BaseStats,
  stacks: InsightStacks,
  options: readonly InsightOption[],
  maxSwordLevel: number,
  maxCooldownReduction: number,
): PlayerStats {
  const sum = { damagePct: 0, moveSpeedPct: 0, pickupPct: 0, cooldownPct: 0, maxHp: 0 };
  let swordLevel = 1;
  for (const option of options) {
    const n = stacks[option.id] ?? 0;
    if (n <= 0) continue;
    const effect = option.effect;
    if (effect.kind === 'swordLevel') {
      swordLevel += n;
    } else if (effect.kind === 'stat') {
      sum[effect.stat] += effect.value * n;
    }
  }
  return {
    maxHp: base.maxHp + sum.maxHp,
    moveSpeed: base.moveSpeed * (1 + sum.moveSpeedPct),
    pickupRadius: base.pickupRadius * (1 + sum.pickupPct),
    damageMul: 1 + sum.damagePct,
    cooldownMul: 1 - Math.min(sum.cooldownPct, maxCooldownReduction),
    swordLevel: Math.min(swordLevel, maxSwordLevel),
  };
}
