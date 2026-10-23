// 顿悟三选一的候选项（M1 版本：初始法宝升级 + 通用属性；M2 加入新法宝与功法）

export type InsightEffect =
  /** 青罡竹剑等级 +1 */
  | { kind: 'swordLevel' }
  /** 属性加成：value 为每层加成量 */
  | { kind: 'stat'; stat: StatKey; value: number }
  /** 立即回复气血（不可升满，作为兜底选项） */
  | { kind: 'heal'; value: number };

/**
 * damagePct：伤害提高比例；moveSpeedPct：移速提高比例；pickupPct：拾取范围提高比例；
 * cooldownPct：法宝冷却缩短比例；maxHp：气血上限提高值
 */
export type StatKey = 'damagePct' | 'moveSpeedPct' | 'pickupPct' | 'cooldownPct' | 'maxHp';

export interface InsightOption {
  id: string;
  name: string;
  /** 卡片说明 */
  desc: string;
  /** 最多可选次数 */
  maxStacks: number;
  effect: InsightEffect;
}

export const INSIGHT_OPTIONS: readonly InsightOption[] = [
  { id: 'sword_up', name: '青罡竹剑', desc: '法宝升 1 级', maxStacks: 7, effect: { kind: 'swordLevel' } },
  { id: 'sharp', name: '锋芒', desc: '伤害 +12%', maxStacks: 5, effect: { kind: 'stat', stat: 'damagePct', value: 0.12 } },
  { id: 'swift', name: '御风', desc: '移速 +8%', maxStacks: 5, effect: { kind: 'stat', stat: 'moveSpeedPct', value: 0.08 } },
  { id: 'magnet', name: '纳灵', desc: '拾取范围 +25%', maxStacks: 5, effect: { kind: 'stat', stat: 'pickupPct', value: 0.25 } },
  { id: 'haste', name: '剑意通明', desc: '法宝冷却 -8%', maxStacks: 5, effect: { kind: 'stat', stat: 'cooldownPct', value: 0.08 } },
  { id: 'vital', name: '淬体', desc: '气血上限 +20', maxStacks: 5, effect: { kind: 'stat', stat: 'maxHp', value: 20 } },
];

/** 所有选项都升满时的兜底选项 */
export const FALLBACK_INSIGHT: InsightOption = {
  id: 'recover',
  name: '吐纳',
  desc: '回复 30 气血',
  maxStacks: Number.POSITIVE_INFINITY,
  effect: { kind: 'heal', value: 30 },
};

/** 冷却缩短的上限，防止叠满后冷却过低 */
export const MAX_COOLDOWN_REDUCTION = 0.5;
