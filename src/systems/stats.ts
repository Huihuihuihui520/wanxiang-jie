// 主角局内基础属性计算（纯函数）

import { PILL_EFFECTS, PLAYER_BASE } from '../data/shop';
import type { PillKind } from '../data/types';

export interface PlayerStats {
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly rotationSpeedMul: number;
  readonly damageMul: number;
}

export function createPillCounts(): Record<PillKind, number> {
  return { physique: 0, agility: 0, spirit: 0 };
}

/** 根据已服用的属性丹数量计算实时战斗面板 */
export function computePlayerStats(pills: Readonly<Record<PillKind, number>>): PlayerStats {
  return {
    maxHp: PLAYER_BASE.maxHp + pills.physique * PILL_EFFECTS.physiqueMaxHp,
    moveSpeed: PLAYER_BASE.speed * (1 + pills.agility * PILL_EFFECTS.agilityMovePct),
    rotationSpeedMul: 1 + pills.agility * PILL_EFFECTS.agilityRotationPct,
    damageMul: 1 + pills.spirit * PILL_EFFECTS.spiritDamagePct,
  };
}
