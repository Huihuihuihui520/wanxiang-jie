import type { School, Tier, TreasureDef } from './types';

// 斗法法宝（design.md 8.1 节）。S1 只录三系凡品（开局与副修赠送）；灵、仙、神品与本命神通随内容任务补齐

/** 品阶参数：本系伤害增幅、器灵孔数（孔数已确认：凡 1、灵 1、仙 2、神 3；增幅为初值） */
export const TIER_PARAMS: Readonly<Record<Tier, { amp: number; sockets: number; name: string }>> = {
  fan: { amp: 0.1, sockets: 1, name: '凡品' },
  ling: { amp: 0.2, sockets: 1, name: '灵品' },
  xian: { amp: 0.35, sockets: 2, name: '仙品' },
  shen: { amp: 0.5, sockets: 3, name: '神品' },
};

export const TREASURES_V4: readonly TreasureDef[] = [
  { id: 'qinggang_sword', name: '青罡竹剑', school: 'sword', tier: 'fan', desc: '剑系伤害提高' },
  { id: 'zhenyue_ruler', name: '镇岳玄尺', school: 'body', tier: 'fan', desc: '体系伤害提高' },
  { id: 'baidu_gourd', name: '百毒葫', school: 'poison', tier: 'fan', desc: '毒系伤害提高' },
];

export const TREASURES_BY_ID: Readonly<Record<string, TreasureDef>> = Object.fromEntries(TREASURES_V4.map((t) => [t.id, t]));

/** 各系开局（或选为副修时）赠送的凡品法宝 */
export const STARTING_TREASURE: Readonly<Record<School, string>> = {
  sword: 'qinggang_sword',
  body: 'zhenyue_ruler',
  poison: 'baidu_gourd',
};
