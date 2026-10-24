// 状态系统参数（见 docs/design.md 6.2 节）

export const STATUS_PARAMS = {
  /** 剑痕每次命中刷新五秒，最多七层。 */
  swordMark: { durationMs: 5000, maxStacks: 7 },
  burn: {
    /** 持续时间（毫秒），不叠层，再次施加刷新时间并取较高的每秒伤害 */
    durationMs: 3000,
  },
  poison: {
    /** 持续时间（毫秒），再次施加刷新时间 */
    durationMs: 4000,
    /** 每层每秒伤害 */
    dpsPerStack: 2,
    /** 层数上限 */
    maxStacks: 20,
  },
  paralyze: {
    /** 麻痹期间移速倍率（0 为定身） */
    speedMul: 0,
  },
  armorBreak: {
    /** 破甲期间受到的伤害提高比例 */
    damageTakenPct: 0.25,
  },
  links: {
    /** 联动 1：雷系命中中毒目标时引爆毒层，伤害 = 层数 × 每层每秒伤害 × 该秒数 */
    detonateSeconds: 3,
    /** 联动 2：对破甲目标的暴击率提高 */
    armorBreakCritBonus: 0.2,
    /** 联动 3：对麻痹目标的剑气伤害提高比例 */
    paralyzeSwordBonusPct: 0.3,
  },
} as const;

export type StatusParams = typeof STATUS_PARAMS;

/** 敌人状态染色（见 docs/design.md 6.2 节） */
export const STATUS_COLORS = {
  swordMark: 0x7ee0a0,
  burn: 0xff9a3c,
  poison: 0x7be37b,
  paralyze: 0xfff27a,
  armorBreak: 0x9aa4b8,
} as const;

export type StatusColors = typeof STATUS_COLORS;

