// 主角初始属性（M1 只有 1 个角色）

export const PLAYER_BASE = {
  /** 气血上限 */
  maxHp: 100,
  /** 移动速度（像素/秒） */
  moveSpeed: 260,
  /** 灵气珠拾取（吸附）半径（像素） */
  pickupRadius: 110,
  /** 碰撞半径（像素） */
  radius: 22,
  /** 受击后无敌时间（毫秒），防止被怪物连续扣血 */
  invulnerableMs: 500,
  /** 基础暴击率 */
  critChance: 0.05,
  /** 基础暴击伤害倍率 */
  critMultiplier: 1.5,
} as const;

/** 属性上限，防止叠满后数值失控 */
export const STAT_CAPS = {
  /** 冷却最多缩短比例 */
  cooldownReduction: 0.5,
  /** 受到伤害最多降低比例 */
  damageReduction: 0.6,
  /** 暴击率上限 */
  critChance: 1,
} as const;

/** 顿悟三选一的兜底选项：所有可选项都已升满时出现 */
export const FALLBACK_HEAL = 30;
