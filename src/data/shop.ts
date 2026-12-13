// 主角基础属性、波间坊市与三种属性丹数值配置（阶段 1.5 校准为首波稳买 1–2 件）

import type { PillDef, PillKind } from './types';

export const PLAYER_BASE = {
  maxHp: 100,
  /** 基础移动速度（px/s） */
  speed: 250,
  radius: 16,
  /** 灵珠主动吸引半径（px） */
  pickupRadius: 92,
  /** 受击后短暂接触无敌（ms），防单帧连续扣血 */
  contactInvulnMs: 450,
} as const;

export const SHOP_PARAMS = {
  /** 坊市商品格数 */
  offerCount: 4,
  /** 首次刷新花费（灵珠） */
  baseRefreshCost: 5,
  /** 同波内每次刷新递增花费 */
  refreshCostStep: 3,
  /** 坊市重洗单个法宝五行属性花费（灵珠） */
  rerollElementCost: 4,
  /** 卖出法宝返还比例 */
  sellRefundRatio: 0.6,
  /** 开局初始灵珠（搭配首波掉落稳买 1–2 件法宝） */
  startingOrbs: 10,
} as const;

export const PILL_DEFS: Record<PillKind, PillDef> = {
  physique: {
    kind: 'physique',
    name: '体魄丹',
    basePrice: 10,
    priceStep: 4,
    desc: '最大气血 +20 并恢复 20',
  },
  agility: {
    kind: 'agility',
    name: '身法丹',
    basePrice: 11,
    priceStep: 4,
    desc: '移速 +10%，周天轮转 +8%',
  },
  spirit: {
    kind: 'spirit',
    name: '灵力丹',
    basePrice: 12,
    priceStep: 5,
    desc: '全法宝与湮灭伤害 +15%',
  },
};

export const PILL_EFFECTS = {
  physiqueMaxHp: 20,
  agilityMovePct: 0.1,
  agilityRotationPct: 0.08,
  spiritDamagePct: 0.15,
} as const;
