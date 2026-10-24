import type { TechniqueDef } from './types';

// 剑修功法

export const QINGXIAO_SWORD_ART: TechniqueDef = {
  id: 'qingxiao_sword_art',
  name: '《青霄剑诀》',
  school: 'sword',
  desc: '剑系命中叠剑痕，七层引爆周围敌人',
  perLevel: {},
  triggers: (['hit', 'kill'] as const).map(on => ({ on, when: { sourceTag: 'sword' },
    effect: { kind: 'swordMark', radius: 100, damageBase: 20, damagePerLevel: 10 } })),
};

export const YUJIAN_ART: TechniqueDef = {
  id: 'yujian_art',
  name: '《御剑术》',
  school: 'sword',
  desc: '移动时每层提高法宝冷却恢复速度 8%',
  perLevel: { movingCooldownPct: 0.08 },
};

/** 分光化影的固定距离、偏角与基础伤害比例。 */
export const PROJECTILE_SPLIT = { distance: 200, angle: 0.25, baseDamagePct: 0.3 } as const;
export const FENGUANG_ART: TechniqueDef = {
  id: 'fenguang_art', name: '《分光化影》', school: 'sword',
  desc: '飞剑飞出二百像素后一分为二，分裂伤害随层数提高',
  perLevel: { splitDamagePct: 0.1 },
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
  FENGUANG_ART,
  JINGHONG_ZHAOYING_ART,
  POJIA_JIANYI_ART,
  JIANQI_ZONGHENG_ART,
];
