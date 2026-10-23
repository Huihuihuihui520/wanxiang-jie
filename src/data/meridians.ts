// 大道经脉图（简化版），每条经脉可逐级点亮，单位为悟道点，初值待确认

import type { StatKey } from './techniques/types';

export interface MeridianDef {
  id: string;
  /** 显示名称 */
  name: string;
  /** 显示说明 */
  desc: string;
  /** 每级提供的属性（只能用 StatKey 中已有的属性） */
  perLevel: Readonly<Partial<Record<StatKey, number>>>;
  /** 每级额外增加的“重新顿悟”次数 */
  rerollsPerLevel?: number;
  /** 第 1 级到最高级的消耗，数组长度即最高级 */
  costs: readonly number[];
}

export const MERIDIANS: readonly MeridianDef[] = [
  {
    id: 'qihai',
    name: '气海',
    desc: '每级初始气血 +10',
    perLevel: { maxHp: 10 },
    costs: [10, 20, 35, 55, 80],
  },
  {
    id: 'zushaoyang',
    name: '足少阳',
    desc: '每级移动速度 +3%',
    perLevel: { moveSpeedPct: 0.03 },
    costs: [10, 20, 35, 55, 80],
  },
  {
    id: 'shoutaiyin',
    name: '手太阴',
    desc: '每级拾取范围 +10%',
    perLevel: { pickupPct: 0.1 },
    costs: [10, 20, 35, 55, 80],
  },
  {
    id: 'renmai',
    name: '任脉',
    desc: '每级灵气获取 +5%',
    perLevel: { xpGainPct: 0.05 },
    costs: [10, 20, 35, 55, 80],
  },
  {
    id: 'dumai',
    name: '督脉',
    desc: '每级重新顿悟次数 +1',
    perLevel: {},
    rerollsPerLevel: 1,
    costs: [40, 90],
  },
];
