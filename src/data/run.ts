import type { AttributeCardDef } from './types';

// 单局参数：丹药、元婴雷劫、地图目标、通用属性卡（design.md 第 4、6、9 节）。全部为首轮测试初值

/** 自动回血丹（每局固定携带，不可购买） */
export const PILLS = {
  /** 每局携带数量 */
  count: 3,
  /** 伤害结算后气血低于该比例时服用 */
  thresholdPct: 0.35,
  /** 回复气血上限的比例 */
  healPct: 0.3,
  /** 共享冷却（毫秒） */
  cooldownMs: 8000,
} as const;

/** 元婴雷劫 */
export const TRIBULATION_V4 = {
  durationMs: 30_000,
  /** 每次落雷间隔 */
  strikeIntervalMs: 1200,
  /** 预警时长：基础移速 260 时足够走出 radius */
  telegraphMs: 1000,
  /** 落雷半径 */
  strikeRadius: 90,
  /** 落点相对玩家的最大偏移 */
  strikeSpread: 160,
  /** 每次落雷同时落下的数量 */
  strikesPerWave: 2,
  /** 单次雷击伤害（普通伤害，可减伤） */
  strikeDamage: 22,
  /** 心魔侵扰：强化倍率与作用半径（数量上限见 limits.ts） */
  demon: {
    speedMul: 1.2, damageMul: 1.3, radius: 500,
    /** 每隔多久补充一次强化与幻影 */
    refreshMs: 3000,
    /** 半径内普通敌人少于该数量时补充幻影（总数不超过 limits.ts 上限） */
    phantomBelow: 12,
    /** 每次最多补充的幻影数 */
    phantomsPerRefresh: 3,
    /** 幻影出现在玩家周围的距离 */
    phantomDistance: 420,
  },
} as const;

/** 精英宝箱（design.md 8.1 节）：只出法宝或器灵；高阶法宝按境界开放 */
export const CHEST_V4 = {
  /** 每次给出的选项数 */
  offers: 3,
  /** 各品阶法宝的最低境界 */
  tierRealm: { fan: 'lianqi', ling: 'zhuji', xian: 'jindan', shen: 'yuanying' },
  /** 法宝与器灵的抽取权重 */
  weights: { treasure: 1, spirit: 1 },
} as const;

/** 终局 Boss 计划出现时间与战斗计时上限 */
export const RUN_TIMING = {
  bossAtMs: 15 * 60_000,
  timeLimitMs: 20 * 60_000,
  /** 提前多久提示“引劫入口即将关闭” */
  bossWarningMs: 30_000,
} as const;

/** 地图目标：灵脉、聚灵阵、护宝阵 */
export const MAP_OBJECTIVES = {
  /** 生成距离（像素）；实际容量同时受 limits.ts 的硬上限约束 */
  spawn: { minDistance: 600, maxDistance: 900, maxActive: 4 },
  /** 灵脉耗尽后的淡出时长（毫秒） */
  fadeOutMs: 500,
  vein: { radius: 160, storage: 600, xpPerSec: 12 },
  array: { radius: 220, durationMs: 30_000, killXpMul: 1.5, guardKills: 15 },
  vault: { radius: 120, guardKills: 20 },
  /** 出现时间表（毫秒）：4～12 分钟之间持续有目标 */
  schedule: [
    { kind: 'vein', atMs: 4 * 60_000 },
    { kind: 'vault', atMs: 5 * 60_000 },
    { kind: 'array', atMs: 6 * 60_000 },
    { kind: 'vein', atMs: 8 * 60_000 },
    { kind: 'vault', atMs: 9 * 60_000 },
    { kind: 'array', atMs: 10.5 * 60_000 },
    { kind: 'vault', atMs: 12 * 60_000 },
  ],
} as const;

export type ObjectiveKind = (typeof MAP_OBJECTIVES.schedule)[number]['kind'];

/** 通用属性卡（已确认 4A）：气血、移速、暴击，每种最多 3 次 */
export const ATTRIBUTE_CARDS: readonly AttributeCardDef[] = [
  { id: 'attr_hp', name: '淬体', desc: '气血上限 +25', stats: { maxHp: 25 }, maxPicks: 3 },
  { id: 'attr_speed', name: '轻身', desc: '移速 +6%', stats: { moveSpeedPct: 0.06 }, maxPicks: 3 },
  { id: 'attr_crit', name: '灵觉', desc: '暴击率 +4%', stats: { critChance: 0.04 }, maxPicks: 3 },
];

/** 所有选项都用完后的兜底：回复气血 */
export const FALLBACK_HEAL_V4 = 30;

/** 每局共享的重新抽取次数（升级和宝箱都用这个额度） */
export const REROLLS_PER_RUN = 2;
