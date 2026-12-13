// 战斗数值与击退计算（纯函数）

import { TIER_DAMAGE_MUL } from '../data/artifacts';
import type { ArtifactDef, ArtifactTier } from '../data/types';
import { clampToArena, type ArenaBounds } from './arena';
import type { Vec2 } from './vec';

/** 计算单次法宝出招的直接伤害 */
export function calcArtifactDamage(
  def: ArtifactDef,
  tier: ArtifactTier,
  pressureDamageMul: number,
  playerDamageMul: number,
): number {
  return Math.round(def.baseDamage * TIER_DAMAGE_MUL[tier] * pressureDamageMul * playerDamageMul);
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
