// 五行生克、避红光像素色板、5 组相克湮灭反应与周天轮转参数（v2.0）

import type { AnnihilationPair, Element } from './types';

export interface ElementMeta {
  readonly label: string;
  readonly coreHex: number;
  readonly hex: number;
  readonly glowHex: number;
  readonly css: string;
}

/** 周天标准五行顺序 */
export const ELEMENTS_ORDER: readonly Element[] = ['metal', 'water', 'wood', 'fire', 'earth'];

/** 五行显示元数据（全色板避开敌方预警纯红 #FF1E3C） */
export const ELEMENT_META: Record<Element, ElementMeta> = {
  metal: { label: '金', coreHex: 0xfffbe0, hex: 0xf6c84c, glowHex: 0xb87d14, css: '#f6c84c' },
  water: { label: '水', coreHex: 0xe6fbff, hex: 0x3cc8f5, glowHex: 0x1760a8, css: '#3cc8f5' },
  wood: { label: '木', coreHex: 0xe8ffe6, hex: 0x4ce07a, glowHex: 0x1c7c46, css: '#4ce07a' },
  fire: { label: '火', coreHex: 0xfff0c2, hex: 0xff7a26, glowHex: 0xb82e00, css: '#ff7a26' },
  earth: { label: '土', coreHex: 0xf7e8d0, hex: 0xc88f52, glowHex: 0x6e4523, css: '#c88f52' },
};

/** 五行双词条简述（坊市与择法展示用） */
export const ELEMENT_TRAIT_DESC: Record<Element, string> = {
  metal: '金·斩弹/裂甲',
  water: '水·滞缓/潮涌穿',
  wood: '木·植籽/汲生',
  fire: '火·业火/余烬爆',
  earth: '土·震壁/玄岩盾',
};

/** 标准相生链：金→水→木→火→土→金 */
export const GENERATES: Record<Element, Element> = {
  metal: 'water',
  water: 'wood',
  wood: 'fire',
  fire: 'earth',
  earth: 'metal',
};

/** 逆转相生链（P01 逆周天诀 / P07 逆时针圈）：金→土→火→木→水→金 */
export const REVERSE_GENERATES: Record<Element, Element> = {
  metal: 'earth',
  earth: 'fire',
  fire: 'wood',
  wood: 'water',
  water: 'metal',
};

/** 双向相克表：金↔木、木↔土、土↔水、水↔火、火↔金 */
export const COUNTERS: Record<Element, Element> = {
  metal: 'wood',
  wood: 'earth',
  earth: 'water',
  water: 'fire',
  fire: 'metal',
};

export interface AnnihilationMeta {
  readonly pair: AnnihilationPair;
  readonly name: string;
  readonly colorHex: number;
  readonly desc: string;
}

export const ANNIHILATION_META: Record<AnnihilationPair, AnnihilationMeta> = {
  water_fire: { pair: 'water_fire', name: '玄冥蒸爆', colorHex: 0xbae6fd, desc: '引爆业火总伤并生成消弹减速蒸汽迷雾' },
  fire_metal: { pair: 'fire_metal', name: '赤炼熔锋', colorHex: 0xfb923c, desc: '迸发熔铁碎矢穿透反弹并挂2层裂甲' },
  metal_wood: { pair: 'metal_wood', name: '斩枝催生', colorHex: 0xa3e635, desc: '引爆全部灵籽按生命百分比炸伤并凝回春露' },
  wood_earth: { pair: 'wood_earth', name: '盘根震岳', colorHex: 0x34d399, desc: '聚怪定身后猛烈外震撞墙并叠厚盾' },
  earth_water: { pair: 'earth_water', name: '泥沼镇海', colorHex: 0x38bdf8, desc: '生成滞灵渊减速易伤并增幅飞过的己方弹道' },
};

/** 周天轮转、灵压与 5 组相克湮灭参数 */
export const CYCLE_PARAMS = {
  baseIntervalMs: 600,
  emptySlotIntervalMs: 300,
  maxPressure: 5,
  pressureDamageBonus: 0.22,
  pressureAreaBonus: 0.12,
  neutralCdReduction: 0.12,
  grandCycleHasteStep: 0.06,
  grandCycleMaxHaste: 0.6,
  /** 波 3 起少于 3 本功法间隔惩罚比例 */
  sparseBuildPenaltyRatio: 0.4,
  annihilateBaseRadius: 95,
  annihilatePerStackRadius: 18,
  annihilateBaseSpiritRatio: 1.2,
  annihilatePerStackSpiritRatio: 0.55,
  annihilateKnockback: 460,
} as const;
