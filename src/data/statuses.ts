// 状态参数（麻痹、破甲、灼烧、剑痕；毒层见 src/systems/poison.ts）。v4 没有自动状态联动（design.md 第 0 节）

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

