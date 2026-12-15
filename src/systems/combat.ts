// v3.0 战斗数值计算（招式伤害、护盾破锁、受击与治疗软上限，纯函数）

import { COUNTERS } from '../data/elements';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import { SKILL_TIER_BASE_MUL, SKILL_TIER_SCALE_MUL } from '../data/skillsData';
import type { AnnihilationPair, ArtifactTier, Element, SkillDef } from '../data/types';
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

/** 计算 v3.0 无属性招式单次命中基础伤害（含品阶、力道/灵力/气血缩放与相生灵压增伤） */
export function calcSkillHitDamage(
  skill: SkillDef,
  tier: ArtifactTier,
  strength: number,
  spirit: number,
  maxHp: number,
  pressureDamageMul: number,
  globalDamageMul = 1,
): number {
  const basePart = skill.baseDamage * SKILL_TIER_BASE_MUL[tier];
  const scalePart =
    (strength * skill.strScale + spirit * skill.sprScale + maxHp * skill.hpScale) *
    SKILL_TIER_SCALE_MUL[tier];
  return Math.max(1, Math.round((basePart + scalePart) * pressureDamageMul * globalDamageMul));
}

/** 根据两个相克五行解析所属的 5 组湮灭反应 */
export function resolveAnnihilationPair(a: Element, b: Element): AnnihilationPair {
  const has = (x: Element, y: Element): boolean => (a === x && b === y) || (a === y && b === x);
  if (has('water', 'fire')) return 'water_fire';
  if (has('fire', 'metal')) return 'fire_metal';
  if (has('metal', 'wood')) return 'metal_wood';
  if (has('wood', 'earth')) return 'wood_earth';
  if (has('earth', 'water')) return 'earth_water';
  return resolveAnnihilationPair(a, COUNTERS[a]);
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
