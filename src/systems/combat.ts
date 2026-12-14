// v2.0 战斗数值、5 组相克湮灭解析、护盾破锁、灵盾化炮均摊与单波治疗软上限（纯函数）

import { TIER_DAMAGE_MUL } from '../data/artifacts';
import { COUNTERS, CYCLE_PARAMS } from '../data/elements';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import type { AnnihilationPair, ArtifactDef, ArtifactTier, Element } from '../data/types';
import { clampToArena, type ArenaBounds } from './arena';
import type { Vec2 } from './vec';

export interface IncomingDamageResult {
  readonly dodged: boolean;
  readonly hp: number;
  readonly shield: number;
  readonly shieldBroken: boolean;
  readonly hpLost: number;
}

export interface WaveHealResult {
  readonly hp: number;
  readonly healed: number;
  readonly overflowCredit: number;
  readonly nextWaveHealAccum: number;
}

/** 计算单次功法出招的单发/基础伤害 */
export function calcArtifactDamage(
  def: ArtifactDef,
  tier: ArtifactTier,
  spiritPower: number,
  pressureDamageMul: number,
  playerDamageMul: number,
): number {
  return Math.max(
    1,
    Math.round(
      spiritPower * def.baseDamageRatio * TIER_DAMAGE_MUL[tier] * pressureDamageMul * playerDamageMul,
    ),
  );
}

/** 根据两个相克五行解析所属的 5 组湮灭反应 */
export function resolveAnnihilationPair(a: Element, b: Element): AnnihilationPair {
  const has = (x: Element, y: Element): boolean => (a === x && b === y) || (a === y && b === x);
  if (has('water', 'fire')) return 'water_fire';
  if (has('fire', 'metal')) return 'fire_metal';
  if (has('metal', 'wood')) return 'metal_wood';
  if (has('wood', 'earth')) return 'wood_earth';
  if (has('earth', 'water')) return 'earth_water';
  // 兜底：若按标准克表映射
  const target = COUNTERS[a];
  return resolveAnnihilationPair(a, target);
}

/** B02: 灵盾化炮单拍消耗护盾并按主投射物数量均摊附加伤害 */
export function calcShieldCannonBonus(
  shield: number,
  projectileCount: number,
): { nextShield: number; spent: number; perProjFlatDmg: number } {
  if (shield <= 0) return { nextShield: shield, spent: 0, perProjFlatDmg: 0 };
  const p = PASSIVE_MECHANIC_PARAMS.P17;
  const wanted = Math.max(p.minShieldConsume, Math.round(shield * p.shieldConsumeRatio));
  const spent = Math.min(shield, wanted);
  const totalFlat = spent * p.flatDmgPerShieldSpent;
  const count = Math.max(1, projectileCount);
  return {
    nextShield: shield - spent,
    spent,
    perProjFlatDmg: Math.round(totalFlat / count),
  };
}

/** 结算玩家受击（仅敌方击碎护盾触发 shieldBroken=true -> 1500ms 锁盾） */
export function resolveIncomingDamage(
  hp: number,
  shield: number,
  rawDamage: number,
): IncomingDamageResult {
  if (rawDamage <= 0) return { dodged: false, hp, shield, shieldBroken: false, hpLost: 0 };
  const adjusted = Math.max(1, Math.round(rawDamage));
  const absorbed = Math.min(shield, adjusted);
  const nextShield = Math.max(0, shield - absorbed);
  const hpLost = Math.max(0, adjusted - absorbed);
  const nextHp = Math.max(0, hp - hpLost);
  return {
    dodged: false,
    hp: nextHp,
    shield: nextShield,
    shieldBroken: shield > 0 && nextShield === 0,
    hpLost,
  };
}

/** 单波直接治疗软上限（60% MaxHP 后衰减 75%；满血溢出按 50% 计入满溢化箭） */
export function resolveWaveHeal(
  hp: number,
  maxHp: number,
  rawAmount: number,
  waveHealAccum: number,
  softCapRatio = 0.6,
): WaveHealResult {
  if (rawAmount <= 0) return { hp, healed: 0, overflowCredit: 0, nextWaveHealAccum: waveHealAccum };
  const cap = maxHp * softCapRatio;
  const effectiveRaw = waveHealAccum >= cap ? Math.max(1, Math.round(rawAmount * 0.25)) : rawAmount;
  const room = Math.max(0, maxHp - hp);
  const healed = Math.min(room, effectiveRaw);
  const overflowRaw = Math.max(0, rawAmount - healed);
  const overflowCredit = hp >= maxHp || healed < rawAmount ? Math.floor(overflowRaw * 0.5) : 0;
  return {
    hp: hp + healed,
    healed,
    overflowCredit,
    nextWaveHealAccum: waveHealAccum + healed,
  };
}

/** 湮灭基础范围与伤害 */
export function calcAnnihilationBase(
  pressure: number,
  spiritPower: number,
  damageMul: number,
  bloodSacrificeOn: boolean,
): { radius: number; damage: number } {
  const rBase = CYCLE_PARAMS.annihilateBaseRadius + pressure * CYCLE_PARAMS.annihilatePerStackRadius;
  const dRatio = CYCLE_PARAMS.annihilateBaseSpiritRatio + pressure * CYCLE_PARAMS.annihilatePerStackSpiritRatio;
  const rMul = bloodSacrificeOn ? 1 + PASSIVE_MECHANIC_PARAMS.P25.annihilationRadiusBonus : 1;
  const dMul = bloodSacrificeOn ? 1 + PASSIVE_MECHANIC_PARAMS.P25.annihilationDmgBonus : 1;
  return {
    radius: Math.round(rBase * rMul),
    damage: Math.round(spiritPower * dRatio * damageMul * dMul),
  };
}

/** 计算命中点向外的击退落点 */
export function applyKnockback(
  x: number,
  y: number,
  fromX: number,
  fromY: number,
  distance: number,
  radius: number,
  bounds: ArenaBounds,
): Vec2 {
  if (distance <= 0) return clampToArena(x, y, radius, bounds);
  const dx = x - fromX;
  const dy = y - fromY;
  const len = Math.hypot(dx, dy);
  const nx = len > 1e-4 ? dx / len : 1;
  const ny = len > 1e-4 ? dy / len : 0;
  return clampToArena(x + nx * distance, y + ny * distance, radius, bounds);
}
