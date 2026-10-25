import type { TechniqueDef } from '../types';
import { at, DEG, layers } from './levels';

// 剑修功法（线与穿刺）（docs/techniques-v4.md）。新增功法写在本文件，并加入文件末尾的数组

export const TAIBAI_SWORD_ART: TechniqueDef = {
  id: 'taibai_sword_art', name: '《太白剑诀》', school: 'sword', role: 'core', tags: ['missile'], source: 'direct',
  desc: '朝最近的敌人射出高速直线剑气，穿透成串的敌人', color: 0x00e5ff,
  levels: layers((i) => ({
    attack: {
      // 可命中数 2/3/3/4/5，pierce 表示命中后还能继续穿透的个数
      kind: 'projectile', damage: at([14, 19, 25, 33, 44], i), cooldownMs: at([1100, 1050, 1000, 900, 800], i),
      count: at([1, 1, 2, 2, 3], i), pierce: at([1, 2, 2, 3, 4], i), speed: 900, range: 420,
      spreadRad: at([0, 0, 12, 13, 15], i) * DEG,
    },
  })),
};

export const YOULONG_SWORD_GUARD: TechniqueDef = {
  id: 'youlong_sword_guard', name: '《游龙剑护》', school: 'sword', role: 'aux', tags: ['orbit'], source: 'direct',
  desc: '短剑绕身高速旋转，把贴身的普通敌人推开', color: 0x7fe9ff,
  levels: layers((i) => ({
    attack: {
      kind: 'orbit', damage: at([8, 11, 15, 20, 26], i), count: at([2, 3, 3, 4, 5], i),
      radius: at([75, 75, 85, 85, 95], i), angularSpeed: (i >= 3 ? 220 : 180) * DEG, hitIntervalMs: 350,
      knockback: 40, knockbackIntervalMs: 1000,
    },
  })),
};

export const YUEHUA_SLASH: TechniqueDef = {
  id: 'yuehua_slash', name: '《月华横斩》', school: 'sword', role: 'aux', tags: ['area'], source: 'direct',
  desc: '朝最近的敌人挥出 120° 新月剑弧', color: 0xe0f7fa,
  levels: layers((i) => ({
    attack: {
      kind: 'sweep', damage: at([16, 22, 30, 40, 52], i), cooldownMs: at([2200, 2000, 1800, 1600, 1400], i),
      range: at([130, 145, 160, 175, 190], i), arcRad: 120 * DEG, knockback: 0,
    },
  })),
};

export const LIEKONG_SWORD_QI: TechniqueDef = {
  id: 'liekong_sword_qi', name: '《裂空剑气》', school: 'sword', role: 'aux', tags: ['missile'], source: 'direct',
  desc: '向移动方向背后扇射短剑气，静止时朝最近敌人；每次齐射对同一目标最多命中两道', color: 0x00e5ff,
  levels: layers((i) => ({ attack: {
    kind: 'projectile', damage: at([10, 14, 19, 25, 33], i), cooldownMs: at([1600, 1500, 1400, 1300, 1200], i),
    count: at([3, 4, 5, 6, 7], i), pierce: 0, speed: 700, range: 260, spreadRad: 60 * DEG,
    reverseMovement: true, volleyHitLimit: 2,
  } })),
};

export const MINGJING_SWORD_HEART: TechniqueDef = {
  id: 'mingjing_sword_heart', name: '《明镜剑心》', school: 'sword', role: 'aux', tags: ['passive'], source: 'trigger',
  desc: '提高暴击率；暴击使所有剑修功法剩余冷却缩短 0.15 秒，每 0.5 秒最多一次', color: 0xffffff,
  levels: layers((i) => ({ stats: { critChance: at([0.04, 0.07, 0.10, 0.14, 0.18], i) },
    critAdvance: { advanceMs: 150, intervalMs: 500 } })),
};

export const DUANSHUI_FLOW: TechniqueDef = {
  id: 'duanshui_flow', name: '《断水流光》', school: 'sword', role: 'aux', tags: ['passive'], source: 'trigger',
  desc: '每移动 240 像素向最近敌人射出流光剑丝，最短间隔 0.4 秒，同屏最多 12 道', color: 0xe0f7fa,
  levels: layers((i) => ({ distanceShot: {
    spacing: 240, intervalMs: 400, damage: at([9, 13, 18, 24, 32], i), count: at([2, 2, 3, 3, 4], i),
    range: 350, speed: 900, maxActive: 12,
  } })),
};

export const JIANGANG_GUARD: TechniqueDef = {
  id: 'jiangang_guard', name: '《剑罡护体》', school: 'sword', role: 'aux', tags: ['shield', 'passive'], source: 'trigger',
  desc: '剑修功法每击杀六名敌人凝一层剑罡；挡一次接触伤害，碎裂迸出三道短剑气；计入护盾上限', color: 0x7fe9ff,
  levels: layers((i) => ({ swordGuard: {
    kills: 6, maxLayers: at([2, 3, 3, 4, 5], i), damage: at([10, 14, 19, 25, 32], i),
    count: 3, range: 150, speed: 700, intervalMs: 300,
  } })),
};

export const LUOXING_SWORD_ARRAY: TechniqueDef = {
  id: 'luoxing_sword_array', name: '《落星剑阵》', school: 'sword', role: 'aux', tags: ['zone'], source: 'direct',
  desc: '在敌群处降下剑阵，每 0.5 秒切割阵内敌人', color: 0x00e5ff,
  levels: layers((i) => ({
    attack: {
      kind: 'zone', damage: at([7, 10, 14, 19, 25], i), cooldownMs: at([4500, 4200, 4000, 3800, 3500], i),
      lifetimeMs: at([3000, 3000, 3500, 3500, 4000], i), radius: at([80, 90, 100, 110, 125], i),
      tickMs: 500, placement: 'densest', searchRadius: 300, maxActive: 2,
    },
  })),
};

export const WUYING_SOUL_SWORD: TechniqueDef = {
  id: 'wuying_soul_sword', name: '《无影追魂剑》', school: 'sword', role: 'aux', tags: ['missile'], source: 'direct',
  desc: '锁定气血最高的精英或首领，从空中刺下细剑', color: 0xe0f7fa,
  levels: layers((i) => ({
    attack: {
      kind: 'projectile', damage: at([22, 32, 45, 62, 85], i), cooldownMs: at([2600, 2400, 2200, 2000, 1800], i),
      count: at([1, 1, 1, 2, 2], i), pierce: 0, speed: 1400, range: 450, spreadRad: 0,
      targeting: 'highestHpElite', landRadius: 24,
    },
  })),
};

export const BILUO_POISON_SWORD: TechniqueDef = {
  id: 'biluo_poison_sword', name: '《碧落凝毒剑》', school: 'sword', role: 'link', tags: ['passive'], source: 'trigger',
  desc: '剑修飞行物命中叠毒；命中十层以上消耗五层炸开十字翠绿剑花，每层造成触发伤害并给周围叠毒', color: 0x00e676,
  link: { main: 'sword', sub: 'poison' },
  levels: layers((i) => ({
    poison: { stacks: at([2, 2, 3, 3, 4], i) },
    biluo: {
      damagePerStack: at([10, 13, 16, 20, 25], i),
      consumeStacks: 5,
      thresholdStacks: 10,
      radius: 70,
      aoeStacks: 2,
      intervalMs: 600,
    },
  })),
};

export const CHONGJUN_POZHEN_SWORD: TechniqueDef = {
  id: 'chongjun_pozhen_sword', name: '《重钧破阵剑》', school: 'sword', role: 'link', tags: ['passive'], source: 'direct',
  desc: '剑修飞行物射程-30%但宽度翻倍并附带气血伤害；身边有敌人受击或反震时向四周环射6道短距重剑', color: 0xc67c26,
  link: { main: 'sword', sub: 'body' },
  levels: layers((i) => ({
    chongjun: {
      hpRatio: at([0.06, 0.07, 0.08, 0.09, 0.10], i),
      swordDamage: at([14, 20, 28, 38, 50], i),
      rangeMul: 0.7,
      widthMul: 2,
      nearRadius: 130,
      ringSwords: 6,
      ringRange: 150,
      ringKnockback: 25,
      intervalMs: 600,
    },
  })),
};

export const SWORD_TECHNIQUES: readonly TechniqueDef[] = [
  TAIBAI_SWORD_ART, YOULONG_SWORD_GUARD, YUEHUA_SLASH, LIEKONG_SWORD_QI,
  MINGJING_SWORD_HEART, DUANSHUI_FLOW, JIANGANG_GUARD,
  LUOXING_SWORD_ARRAY, WUYING_SOUL_SWORD, BILUO_POISON_SWORD,
  CHONGJUN_POZHEN_SWORD,
];
