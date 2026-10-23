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
} as const;
