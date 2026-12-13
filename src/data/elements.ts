// 五行生克与周天轮转数值（集中配置，便于后续调参）

import type { Element } from './types';

export interface ElementMeta {
  readonly label: string;
  readonly hex: number;
  readonly css: string;
}

/** 周天标准五行顺序 */
export const ELEMENTS_ORDER: readonly Element[] = ['metal', 'water', 'wood', 'fire', 'earth'];

/** 五行显示元数据 */
export const ELEMENT_META: Record<Element, ElementMeta> = {
  metal: { label: '金', hex: 0xf5d061, css: '#f5d061' },
  water: { label: '水', hex: 0x4ea8de, css: '#4ea8de' },
  wood: { label: '木', hex: 0x52b788, css: '#52b788' },
  fire: { label: '火', hex: 0xef5b5b, css: '#ef5b5b' },
  earth: { label: '土', hex: 0xc98a4b, css: '#c98a4b' },
};

/** 相生链：金→水→木→火→土→金 */
export const GENERATES: Record<Element, Element> = {
  metal: 'water',
  water: 'wood',
  wood: 'fire',
  fire: 'earth',
  earth: 'metal',
};

/** 相克表：金克木、木克土、土克水、水克火、火克金 */
export const COUNTERS: Record<Element, Element> = {
  metal: 'wood',
  wood: 'earth',
  earth: 'water',
  water: 'fire',
  fire: 'metal',
};

/** 周天轮转、灵压与五行湮灭参数 */
export const CYCLE_PARAMS = {
  /** 法宝槽基础轮转间隔（ms） */
  baseIntervalMs: 600,
  /** 空槽快速走过间隔（ms），防单法宝无限速射 */
  emptySlotIntervalMs: 350,
  /** 灵压上限层数 */
  maxPressure: 5,
  /** 每层灵压增加下一招伤害比例 */
  pressureDamageBonus: 0.35,
  /** 每层灵压增加下一招体积/范围比例 */
  pressureAreaBonus: 0.15,
  /** 同属性或无关相邻的稳态冷却缩减比例 */
  neutralCdReduction: 0.12,
  /** 大周天每满一圈提供的轮转加速比例 */
  grandCycleHasteStep: 0.08,
  /** 大周天加速叠加上限比例 */
  grandCycleMaxHaste: 0.6,
  /** 五行湮灭爆基础伤害 */
  annihilateBaseDamage: 28,
  /** 五行湮灭爆每层灵压额外伤害 */
  annihilatePerStackDamage: 30,
  /** 五行湮灭爆基础半径（px） */
  annihilateBaseRadius: 90,
  /** 五行湮灭爆每层额外半径（px） */
  annihilatePerStackRadius: 16,
  /** 五行湮灭爆强力击退距离（px） */
  annihilateKnockback: 260,
} as const;
