import type { TechniqueDef } from './types';

// 剑修功法

export const QINGXIAO_SWORD_ART: TechniqueDef = {
  id: 'qingxiao_sword_art',
  name: '《青霄剑诀》',
  school: 'sword',
  desc: '每层暴击率 +5%、冷却 -4%',
  perLevel: { critChance: 0.05, cooldownPct: 0.04 },
};

export const SWORD_TECHNIQUES: readonly TechniqueDef[] = [QINGXIAO_SWORD_ART];
