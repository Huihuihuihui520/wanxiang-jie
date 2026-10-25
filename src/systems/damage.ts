import type { DamageSource, School } from '../data/types';
import type { Rng } from './rng';
import type { PlayerStatsV4 } from './stats';

// v4 伤害结算（design.md 7.1 节）：没有自动状态联动
// 直接伤害 = 基础 ×（1 + 法宝本系增幅）× 境界伤害 ×（1 + 主修直接增幅，仅主修流派的直接攻击）× 暴击
// 同一段伤害只乘来源功法所属流派的一件法宝倍率

export interface HitInputV4 {
  base: number;
  school: School;
  source: DamageSource;
  /** 主修流派：决定 directDamagePct 是否生效 */
  main: School;
  /** 目标是否处于破甲 */
  armorBroken: boolean;
  /** 本次直接伤害必定暴击（本命神通“破军”等）；只对直接伤害生效 */
  forceCrit?: boolean;
}

export interface HitResultV4 {
  damage: number;
  crit: boolean;
}

export const ARMOR_BREAK_TAKEN_PCT = 0.25;

/** 攻击功法的基础伤害：参数伤害 + 气血系数（功法自身 + 体系被动） */
export function attackBase(damage: number, school: School, ownHpPct: number, stats: Readonly<PlayerStatsV4>): number {
  const hpPct = ownHpPct + (school === 'body' ? stats.bodyHpDamagePct : 0);
  return damage + stats.maxHp * hpPct;
}

export function resolveHitV4(input: HitInputV4, stats: Readonly<PlayerStatsV4>, rng: Rng): HitResultV4 {
  let damage = input.base * (1 + stats.schoolAmp[input.school]) * stats.levelDamageMul;
  let crit = false;
  if (input.source === 'direct') {
    if (input.school === input.main) damage *= 1 + stats.directDamagePct;
    // 暴击只对直接伤害生效（design.md 7.1 节）
    crit = rng() < stats.critChance || input.forceCrit === true;
    if (crit) damage *= stats.critMultiplier;
  } else if (input.source === 'poison') {
    damage *= 1 + stats.poisonDpsPct;
  }
  if (input.armorBroken) damage *= 1 + ARMOR_BREAK_TAKEN_PCT;
  return { damage, crit };
}
