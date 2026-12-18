// 主角局内实时战斗属性计算（v2.0：含 +80% 移速软上限、灵力白板、50% 护盾上限）

import { LIMITS } from '../config/limits';
import { PILL_EFFECTS, PLAYER_BASE } from '../data/shop';
import type { PillKind } from '../data/types';
import { EMPTY_XINFA_MODS, type XinfaModifiers } from './xinfa';

export interface PlayerStats {
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly rotationSpeedMul: number;
  readonly spiritPower: number;
  readonly damageMul: number;
  readonly pickupRadius: number;
  readonly shieldCap: number;
}

export function createPillCounts(): Record<PillKind, number> {
  return { physique: 0, agility: 0, spirit: 0 };
}

export function computePlayerStats(
  pills: Readonly<Record<PillKind, number>>,
  mods: XinfaModifiers = EMPTY_XINFA_MODS,
): PlayerStats {
  const maxHp = Math.max(20, PLAYER_BASE.maxHp + pills.physique * PILL_EFFECTS.physiqueMaxHp);
  const rawMoveBonus = pills.agility * PILL_EFFECTS.agilityMovePct + mods.moveSpeedBonus;
  const moveMul = 1 + Math.min(0.8, rawMoveBonus);
  const rotBonus =
    pills.agility * PILL_EFFECTS.agilityRotationPct +
    mods.standRotationBonus +
    mods.lowHpRotationBonus;
  const spiritDmgMul = 1 + pills.spirit * PILL_EFFECTS.spiritDamagePct;
  const globalMul = 1 + mods.waveConvertedShieldDmgBonus;

  return {
    maxHp,
    moveSpeed: PLAYER_BASE.speed * moveMul,
    rotationSpeedMul: Math.max(0.5, 1 + rotBonus),
    spiritPower: PLAYER_BASE.spiritPower * spiritDmgMul,
    damageMul: globalMul,
    pickupRadius: Math.round(PLAYER_BASE.pickupRadius * mods.pickupRadiusMul),
    shieldCap: mods.shieldZeroed ? 0 : Math.round(maxHp * LIMITS.shieldMaxHpRatio),
  };
}
