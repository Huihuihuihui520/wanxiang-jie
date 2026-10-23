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

export const JINGHONG_ZHAOYING_ART: TechniqueDef = {
  id: 'jinghong_zhaoying_art',
  name: '《惊鸿照影》',
  school: 'sword',
  desc: '剑气击杀麻痹之敌时迸发飞剑',
  perLevel: {},
  triggers: [
    {
      on: 'kill',
      when: { sourceTag: 'sword', targetStatus: 'paralyze' },
      cooldownMs: 300,
      effect: {
        kind: 'burst',
        count: 2,
        damagePerLevel: 8,
        range: 300,
        speed: 600,
        tags: ['sword'],
      },
    },
  ],
};

export const POJIA_JIANYI_ART: TechniqueDef = {
  id: 'pojia_jianyi_art',
  name: '《破甲剑意》',
  school: 'sword',
  desc: '剑气暴击时概率破甲',
  perLevel: {},
  triggers: [
    {
      on: 'hit',
      when: { sourceTag: 'sword', crit: true },
      chance: 0.5,
      effect: { kind: 'applyStatus', status: 'armorBreak', value: 1500 },
    },
  ],
};

export const JIANQI_ZONGHENG_ART: TechniqueDef = {
  id: 'jianqi_zongheng_art',
  name: '《剑气纵横》',
  school: 'sword',
  desc: '剑气击杀时概率迸发剑气',
  perLevel: {},
  triggers: [
    {
      on: 'kill',
      when: { sourceTag: 'sword' },
      chance: 0.15,
      cooldownMs: 500,
      effect: {
        kind: 'burst',
        count: 3,
        damagePerLevel: 6,
        range: 260,
        speed: 600,
        tags: ['sword'],
      },
    },
  ],
};

export const SWORD_TECHNIQUES: readonly TechniqueDef[] = [
  QINGXIAO_SWORD_ART,
  YUJIAN_ART,
  JIANXIN_ART,
  WANJIAN_ART,
  JINGHONG_ZHAOYING_ART,
  POJIA_JIANYI_ART,
  JIANQI_ZONGHENG_ART,
];
