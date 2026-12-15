// 主角初始白板属性、坊市定价基准与三种基础属性丹配置（v2.0）

import type { ArtifactTier, PillDef, PillKind } from './types';

export const PLAYER_BASE = {
  maxHp: 100,
  /** 基础移动速度（px/s，同步校准纯走位躲避公式） */
  speed: 235,
  /** 基础力道（近战招式缩放基准） */
  strength: 10,
  /** 基础灵力（远程/术法招式与五行湮灭爆基准） */
  spirit: 10,
  /** 兼容旧引用 */
  spiritPower: 10,
  radius: 16,
  pickupRadius: 72,
  contactInvulnMs: 450,
  critRate: 0.05,
  critMult: 1.65,
} as const;

export const SHOP_PARAMS = {
  offerCount: 4,
  baseRefreshCost: 4,
  refreshCostStep: 3,
  rerollElementCost: 4,
  sellRefundRatio: 0.6,
  startingOrbs: 18,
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
