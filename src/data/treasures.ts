import type { School, Tier, TreasureDef } from './types';

// 斗法法宝（docs/techniques-v4.md 1.5、2.5、3.5 节）。目前只录三系凡品（开局与副修赠送）；其余法宝与本命神通随内容任务补齐

/** 品阶参数：本系伤害增幅、器灵孔数（凡 1、灵 1、仙 2、神 3） */
export const TIER_PARAMS: Readonly<Record<Tier, { amp: number; sockets: number; name: string }>> = {
  fan: { amp: 0.1, sockets: 1, name: '凡品' },
  ling: { amp: 0.2, sockets: 1, name: '灵品' },
  xian: { amp: 0.35, sockets: 2, name: '仙品' },
  shen: { amp: 0.55, sockets: 3, name: '神品' },
};

export const TREASURES_V4: readonly TreasureDef[] = [
  { id: 'qingfeng_sword', name: '青锋铁剑', school: 'sword', tier: 'fan', desc: '剑修伤害提高' },
  { id: 'iron_gauntlet', name: '精铁拳套', school: 'body', tier: 'fan', desc: '体修伤害提高' },
  { id: 'qingmu_gourd', name: '青木毒葫芦', school: 'poison', tier: 'fan', desc: '毒修伤害提高' },
];

export const TREASURES_BY_ID: Readonly<Record<string, TreasureDef>> = Object.fromEntries(TREASURES_V4.map((t) => [t.id, t]));

/** 各系开局（或选为副修时）赠送的凡品法宝 */
export const STARTING_TREASURE: Readonly<Record<School, string>> = {
  sword: 'qingfeng_sword',
  body: 'iron_gauntlet',
  poison: 'qingmu_gourd',
};
