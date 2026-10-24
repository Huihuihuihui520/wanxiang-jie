// 由初始属性与功法层数计算主角当前属性

import { PROJECTILE_SPLIT } from '../data/techniques/sword';
import type { StatKey, TechniqueDef } from '../data/techniques/types';
import type { Loadout, OwnedItem } from './loadout';

export interface BaseStats {
  maxHp: number;
  moveSpeed: number;
  pickupRadius: number;
  critChance: number;
  critMultiplier: number;
}

export interface StatCaps {
  cooldownReduction: number;
  damageReduction: number;
  critChance: number;
}

export interface PlayerStats {
  maxHp: number;
  moveSpeed: number;
  pickupRadius: number;
  movingCooldownPct: number;
  splitDamagePct: number;
  /** 伤害倍率 */
  damageMul: number;
  /** 冷却倍率（越小越快） */
  cooldownMul: number;
  /** 法宝范围倍率 */
  areaMul: number;
  /** 额外投射物/环绕物数量 */
  extraProjectiles: number;
  extraPierce: number;
  bossDamagePct: number;
  critChance: number;
  critMultiplier: number;
  /** 受到伤害倍率（越小越耐打） */
  damageTakenMul: number;
  regenPerSec: number;
  /** 身体接触敌人时每秒造成的伤害 */
  contactDps: number;
  /** 灵气获取倍率 */
  xpGainMul: number;
}

/** 汇总功法提供的各项属性 */
export function sumTechniqueStats(
  loadout: Loadout,
  techniques: Readonly<Record<string, TechniqueDef>>,
): Record<StatKey, number> {
  const sum: Record<StatKey, number> = {
    damagePct: 0,
    moveSpeedPct: 0,
    pickupPct: 0,
    cooldownPct: 0,
    areaPct: 0,
    extraPierce: 0,
    bossDamagePct: 0,
    extraProjectiles: 0,
    maxHp: 0,
    critChance: 0,
    critDamagePct: 0,
    damageReductionPct: 0,
    regenPerSec: 0,
    contactDps: 0,
    xpGainPct: 0,
    hpToDamagePct: 0,
    movingCooldownPct: 0,
    splitDamagePct: 0,
  };
  for (const item of loadout.techniques) {
    const def = techniques[item.id];
    if (!def) continue;
    for (const [key, value] of Object.entries(def.perLevel) as [StatKey, number][]) {
      sum[key] += value * item.level;
    }
  }
  return sum;
}

export function computeStats(
  base: BaseStats,
  loadout: Loadout,
  techniques: Readonly<Record<string, TechniqueDef>>,
  caps: StatCaps,
  extra: readonly OwnedItem[] = [],
): PlayerStats {
  const s = sumTechniqueStats({ ...loadout, techniques: [...loadout.techniques, ...extra] }, techniques);
  const maxHp = base.maxHp + s.maxHp;
  return {
    maxHp,
    movingCooldownPct: s.movingCooldownPct,
    splitDamagePct: s.splitDamagePct > 0 ? PROJECTILE_SPLIT.baseDamagePct + s.splitDamagePct : 0,
    moveSpeed: base.moveSpeed * (1 + s.moveSpeedPct),
    pickupRadius: base.pickupRadius * (1 + s.pickupPct),
    // 气血转攻击：每 100 点气血上限提高 hpToDamagePct 的伤害
    damageMul: 1 + s.damagePct + s.hpToDamagePct * (maxHp / 100),
    cooldownMul: 1 - Math.min(s.cooldownPct, caps.cooldownReduction),
    areaMul: 1 + s.areaPct,
    extraProjectiles: Math.floor(s.extraProjectiles),
    extraPierce: Math.floor(s.extraPierce),
    bossDamagePct: s.bossDamagePct,
    critChance: Math.min(base.critChance + s.critChance, caps.critChance),
    critMultiplier: base.critMultiplier * (1 + s.critDamagePct),
    damageTakenMul: 1 - Math.min(s.damageReductionPct, caps.damageReduction),
    regenPerSec: s.regenPerSec,
    contactDps: s.contactDps,
    xpGainMul: 1 + s.xpGainPct,
  };
}
