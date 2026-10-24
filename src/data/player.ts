// 主角初始属性（M1 只有 1 个角色）

export const PLAYER_BASE = {
  /** 气血上限 */
  maxHp: 100,
  /** 移动速度（像素/秒） */
  moveSpeed: 260,
  /** 碰撞半径（像素） */
  radius: 22,
  /** 受击后无敌时间（毫秒），防止被怪物连续扣血 */
  invulnerableMs: 500,
  /** 基础暴击率 */
  critChance: 0.05,
  /** 基础暴击伤害倍率 */
  critMultiplier: 1.5,
} as const;

/** 境界伤害：每提升 1 级，主角造成的全部伤害 +2%（40 级共 +78%）。功法满层后升级仍然变强 */
export const LEVEL_DAMAGE_PCT = 0.02;

/** 属性上限，防止叠满后数值失控 */
export const STAT_CAPS = {
  /** 受到伤害最多降低比例 */
  damageReduction: 0.6,
  /** 暴击率上限 */
  critChance: 1,
} as const;
