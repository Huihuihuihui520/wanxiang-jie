// 数值估算的统一假设（见 src/systems/balance.ts）

export const BALANCE_ASSUMPTIONS = {
  /** 怪群密度：约每 70×70 像素一只，对应被包围时的情形 */
  crowdDensity: 1 / (70 * 70),
  enemyRadius: 18,
  projectileRadius: 10,
  orbitRadius: 12,
} as const;

/** 报告中考察的时间点（分钟） */
export const BALANCE_MINUTES = [0, 2, 5, 10, 15] as const;

/** 报告中考察的法宝等级 */
export const BALANCE_LEVELS = [1, 4, 8] as const;
