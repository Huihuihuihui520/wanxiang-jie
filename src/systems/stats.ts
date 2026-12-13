// 主角局内实时战斗属性计算（属性丹 + 心法加成，纯函数）

import { LIMITS } from '../config/limits';
import { PILL_EFFECTS, PLAYER_BASE } from '../data/shop';
import type { PillKind } from '../data/types';
import { EMPTY_XINFA_MODS, type XinfaModifiers } from './xinfa';

export interface PlayerStats {
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly rotationSpeedMul: number;
  readonly damageMul: number;
  readonly pickupRadius: number;
  readonly shieldCap: number;
}

export function createPillCounts(): Record<PillKind, number> {
  return { physique: 0, agility: 0, spirit: 0 };
}

/** 根据已服用的属性丹与心法计算实时战斗面板 */
export function computePlayerStats(
  pills: Readonly<Record<PillKind, number>>,
  mods: XinfaModifiers = EMPTY_XINFA_MODS,
): PlayerStats {
  const baseMaxHp = PLAYER_BASE.maxHp + pills.physique * PILL_EFFECTS.physiqueMaxHp;
  return {
    maxHp: Math.max(20, Math.round(baseMaxHp * mods.maxHpMul)),
    moveSpeed: PLAYER_BASE.speed * (1 + pills.agility * PILL_EFFECTS.agilityMovePct + mods.moveSpeedBonus),
    rotationSpeedMul: 1 + pills.agility * PILL_EFFECTS.agilityRotationPct + mods.rotationBonus,
    damageMul: (1 + pills.spirit * PILL_EFFECTS.spiritDamagePct) * mods.globalDamageMul,
    pickupRadius: Math.round(PLAYER_BASE.pickupRadius * mods.pickupRadiusMul),
    shieldCap: Math.round(LIMITS.maxPlayerShieldBase * mods.earthShieldMul),
  };
}
