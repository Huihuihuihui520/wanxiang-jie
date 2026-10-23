import type { TechniqueDef } from './types';

// 剑修功法

export const QINGXIAO_SWORD_ART: TechniqueDef = {
  id: 'qingxiao_sword_art',
  name: '《青霄剑诀》',
  school: 'sword',
  desc: '每层暴击率 +5%、冷却 -4%',
  perLevel: { critChance: 0.05, cooldownPct: 0.04 },
};

export const YUJIAN_ART: TechniqueDef = {
  id: 'yujian_art',
  name: '《御剑术》',
  school: 'sword',
  desc: '第 2、4 层投射物与环绕物 +1',
  perLevel: { extraProjectiles: 0.5 },
};

export const JIANXIN_ART: TechniqueDef = {
  id: 'jianxin_art',
  name: '《剑心通明》',
  school: 'sword',
  desc: '每层暴击伤害 +15%',
  perLevel: { critDamagePct: 0.15 },
};

export const WANJIAN_ART: TechniqueDef = {
  id: 'wanjian_art',
  name: '《万剑归流》',
  school: 'sword',
  desc: '每层范围 +8%、伤害 +5%',
  perLevel: { areaPct: 0.08, damagePct: 0.05 },
};

export const SWORD_TECHNIQUES: readonly TechniqueDef[] = [
  QINGXIAO_SWORD_ART,
  YUJIAN_ART,
  JIANXIN_ART,
  WANJIAN_ART,
];
