// 局外境界修炼消耗（MVP 只到金丹），单位为悟道点，初值待确认

import type { RealmId } from './realms';

export interface RealmStageDef {
  /** 境界 id，对应 src/data/realms.ts */
  realm: RealmId;
  /** 每个小境界（第 1 层到第 N 层）的悟道点消耗，数组长度即层数 */
  stageCosts: readonly number[];
  /** 圆满后突破到下一大境界的消耗；没有下一境界时为 null */
  breakthroughCost: number | null;
  /** 突破试炼：'domainLord' 表示需要击杀一次界域主宰；null 表示无 */
  trial: 'domainLord' | null;
}

export const REALM_PROGRESS: readonly RealmStageDef[] = [
  {
    realm: 'lianqi',
    stageCosts: [6, 7, 8, 9, 10, 11, 12, 13, 14],
    breakthroughCost: 60,
    trial: null,
  },
  {
    realm: 'zhuji',
    stageCosts: [15, 16, 17, 18, 19, 20, 21, 22, 23],
    breakthroughCost: 120,
    trial: 'domainLord',
  },
  {
    realm: 'jindan',
    stageCosts: [],
    breakthroughCost: null,
    trial: null,
  },
];
