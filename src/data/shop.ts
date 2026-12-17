// 主角 8 维初始白板属性、淬脉升级涨幅与坊市定价基准（v3.0 唯一真相来源：docs/v3-spec.md）

import type { ArtifactTier, ItemRarity, PillDef, PillKind, StatKey } from './types';

export const PLAYER_BASE = {
  /** 基础气血 */
  maxHp: 100,
  /** 基础护体 */
  armor: 0,
  /** 基础身法移速（px/s） */
  speed: 225,
  /** 基础力道（近战招式缩放基准） */
  strength: 10,
  /** 基础灵力（远程/术法招式与五行湮灭爆基准） */
  spirit: 10,
  /** 兼容旧引用 */
  spiritPower: 10,
  /** 基础全局攻速加成 */
  atkSpeedPct: 0,
  /** 基础会心率 */
  critRate: 0.05,
  /** 基础噬灵吸血概率 */
  lifestealPct: 0,
  radius: 16,
  pickupRadius: 72,
  contactInvulnMs: 450,
  critMult: 1.65,
} as const;

/** 8 维淬脉升级 4 选 1 单次基础涨幅 */
export const STAT_UPGRADE_BASE: Record<StatKey, number> = {
  maxHp: 10,
  armor: 2,
  moveSpeedPct: 0.06,
  strength: 4,
  spirit: 4,
  atkSpeedPct: 0.08,
  critRatePct: 0.05,
  lifestealPct: 0.03,
};

/** 8 维淬脉升级稀有度倍率（凡 1× / 灵 1.5× / 仙 2.2×） */
export const UPGRADE_RARITY_MULT: Record<ItemRarity, number> = {
  1: 1,
  2: 1.5,
  3: 2.2,
};

/** 8 维淬脉属性键固定顺序 */
export const ALL_STAT_KEYS: readonly StatKey[] = [
  'maxHp',
  'armor',
  'moveSpeedPct',
  'strength',
  'spirit',
  'atkSpeedPct',
  'critRatePct',
  'lifestealPct',
];

/** 8 维淬脉属性中文名称 */
export const STAT_LABELS: Record<StatKey, string> = {
  maxHp: '气血',
  armor: '护体',
  moveSpeedPct: '身法',
  strength: '力道',
  spirit: '灵力',
  atkSpeedPct: '攻速',
  critRatePct: '会心',
  lifestealPct: '噬灵',
};

/** 8 维淬脉属性一句话功能说明 */
export const STAT_HINTS: Record<StatKey, string> = {
  maxHp: '提升生命上限，并等额恢复当前气血',
  armor: '线性减免敌方伤害；为负时承受额外伤害',
  moveSpeedPct: '提升移动速度，走位躲避弹幕与红圈预警',
  strength: '提升近战招式（短匕/重剑/重锤）伤害',
  spirit: '提升远程/术法伤害与五行湮灭爆伤害',
  atkSpeedPct: '缩短所有阵眼招式基础冷却时间',
  critRatePct: '提高暴击概率，触发招式高额暴击倍率',
  lifestealPct: '非持续命中按概率回 1 血（每秒上限 10 血）',
};

export const SHOP_PARAMS = {
  offerCount: 4,
  baseRefreshCost: 4,
  refreshCostStep: 3,
  changeElementCost: 6,
  sellRefundRatio: 0.6,
  startingOrbs: 18,
  quenchBaseCost: 30,
  quenchCostStep: 20,
  itemPriceInflationPerWave: 0.08,
} as const;

/** 功法 1~4 阶（凡/灵/仙/神）商店定价 */
export const SKILL_TIER_PRICE: Record<ArtifactTier, number> = {
  1: 12,
  2: 24,
  3: 44,
  4: 76,
};

export const PILL_DEFS: Record<PillKind, PillDef> = {
  physique: {
    kind: 'physique',
    name: '体魄丹',
    basePrice: 10,
    priceStep: 4,
    desc: '最大气血 +15 并恢复 15',
  },
  agility: {
    kind: 'agility',
    name: '身法丹',
    basePrice: 10,
    priceStep: 4,
    desc: '移速 +5%，周天轮转 +6%',
  },
  spirit: {
    kind: 'spirit',
    name: '灵力丹',
    basePrice: 10,
    priceStep: 4,
    desc: '灵力与全局伤害 +12%',
  },
};

export const PILL_EFFECTS = {
  physiqueMaxHp: 15,
  agilityMovePct: 0.05,
  agilityRotationPct: 0.06,
  spiritDamagePct: 0.12,
} as const;
