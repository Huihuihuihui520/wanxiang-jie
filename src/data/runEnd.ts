/** 界域主宰在第十五分钟出现，提前三十秒预告。 */
export const DOMAIN_LORD = {
  appearsAtMs: 900000, enemyId: 'domain_lord', spawnDistance: 520, warnBeforeMs: 30000,
} as const;
/** 第二十分钟天道清算，提前一分钟预告。 */
export const RECKONING = { atMs: 1200000, warnBeforeMs: 60000 } as const;
/** 悟道点公式初值，待项目负责人确认；平衡调整只需改表。 */
export const SETTLEMENT = { perMinute: 2, perSect: 15, perTribulation: 8, clearBonus: 40 } as const;
