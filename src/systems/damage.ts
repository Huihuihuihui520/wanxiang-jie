// 伤害结算：暴击与三条状态联动（见 docs/design.md 6.2 节）

import type { StatusParams } from '../data/statuses';
import type { DamageTag } from '../data/types';
import type { Rng } from './rng';
import { isArmorBroken, isParalyzed, type StatusState } from './status';

export interface HitInput {
  /** 法宝本身的伤害 */
  base: number;
  tags: readonly DamageTag[];
  damageMul: number;
  critChance: number;
  critMultiplier: number;
}

export interface HitResult {
  damage: number;
  crit: boolean;
  /** 是否引爆了毒层（引爆后毒层清零） */
  detonated: boolean;
}

/** 结算一次命中。若引爆毒层，会把目标的毒层清零 */
export function resolveHit(input: HitInput, s: StatusState, p: StatusParams, rng: Rng): HitResult {
  let damage = input.base * input.damageMul;

  // 联动 3：对麻痹目标的剑气伤害提高
  if (input.tags.includes('sword') && isParalyzed(s)) {
    damage *= 1 + p.links.paralyzeSwordBonusPct;
  }

  // 联动 2：对破甲目标的暴击率提高
  const critChance = input.critChance + (isArmorBroken(s) ? p.links.armorBreakCritBonus : 0);
  const crit = rng() < critChance;
  if (crit) damage *= input.critMultiplier;

  if (isArmorBroken(s)) damage *= 1 + p.armorBreak.damageTakenPct;

  // 联动 1：雷系伤害命中中毒目标时，立即引爆毒层
  let detonated = false;
  if (input.tags.includes('thunder') && s.poisonStacks > 0) {
    damage += s.poisonStacks * p.poison.dpsPerStack * p.links.detonateSeconds;
    s.poisonStacks = 0;
    s.poisonMs = 0;
    detonated = true;
  }

  return { damage, crit, detonated };
}
