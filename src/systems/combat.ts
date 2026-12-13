// 战斗数值、护盾承伤、限额回血与击退落点计算（纯函数）

import { TIER_DAMAGE_MUL } from '../data/artifacts';
import type { ArtifactDef, ArtifactTier } from '../data/types';
import { clampToArena, type ArenaBounds } from './arena';
import type { Vec2 } from './vec';

export interface IncomingDamageResult {
  readonly dodged: boolean;
  readonly hp: number;
  readonly shield: number;
  readonly shieldBroken: boolean;
  readonly hpLost: number;
}

export interface HealResult {
  readonly hp: number;
  readonly shield: number;
  readonly healed: number;
  readonly shieldAdded: number;
}

/** 计算单次功法出招的直接伤害 */
export function calcArtifactDamage(
  def: ArtifactDef,
  tier: ArtifactTier,
  pressureDamageMul: number,
  playerDamageMul: number,
): number {
  return Math.round(def.baseDamage * TIER_DAMAGE_MUL[tier] * pressureDamageMul * playerDamageMul);
}

/** 结算玩家受击：先判定闪避，再扣除铁骨减伤，优先消耗护盾后扣气血 */
export function resolveIncomingDamage(
  hp: number,
  shield: number,
  rawDamage: number,
  flatArmor: number,
  extraTaken: number,
  dodgeRoll: number,
  dodgeChance: number,
): IncomingDamageResult {
  if (rawDamage <= 0) {
    return { dodged: false, hp, shield, shieldBroken: false, hpLost: 0 };
  }
  if (dodgeChance > 0 && dodgeRoll < dodgeChance) {
    return { dodged: true, hp, shield, shieldBroken: false, hpLost: 0 };
  }
  const adjusted = Math.max(1, rawDamage - flatArmor + extraTaken);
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

/** 结算治疗与满血溢出转护盾（归元诀 4 阶） */
export function resolveHeal(
  hp: number,
  maxHp: number,
  shield: number,
  shieldCap: number,
  amount: number,
  overhealToShield: boolean,
): HealResult {
  if (amount <= 0) return { hp, shield, healed: 0, shieldAdded: 0 };
  const room = Math.max(0, maxHp - hp);
  const healed = Math.min(room, amount);
  const nextHp = hp + healed;
  const overflow = amount - healed;
  const shieldAdded =
    overhealToShield && overflow > 0 ? Math.min(Math.max(0, shieldCap - shield), overflow) : 0;
  return {
    hp: nextHp,
    shield: shield + shieldAdded,
    healed,
    shieldAdded,
  };
}

/** 计算命中点向外的击退落点，始终限制在封闭竞技场四壁内 */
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
