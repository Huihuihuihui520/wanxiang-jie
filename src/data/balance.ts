// 数值估算的统一假设（见 src/systems/balance.ts）

export const BALANCE_ASSUMPTIONS = {
  /** 怪群密度：约每 70×70 像素一只，对应被包围时的情形 */
  crowdDensity: 1 / (70 * 70),
  enemyRadius: 18,
  projectileRadius: 10,
  orbitRadius: 12,
  /** 主角气血上限（不灭崩山尺附加伤害按此估算，取基础值，与“无功法加成”一致） */
  playerMaxHp: 100,
} as const;

/** 报告中考察的时间点（分钟） */
export const BALANCE_MINUTES = [0, 2, 5, 10, 15] as const;

/** 护栏 5：本命仙器第 10 分钟清怪/秒至少为对应基础法宝 8 级的倍数（设计决策，2026-10-24 确认） */
export const EVOLVED_MIN_RATIO = 1.5;

/** 护栏 5 考察的时间点（分钟） */
export const EVOLVED_CHECK_MINUTE = 10;

/** 报告中考察的法宝等级 */
export const BALANCE_LEVELS = [1, 4, 8] as const;
