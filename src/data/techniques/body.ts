import type { TechniqueDef } from '../types';
import { LIMITS } from '../../config/limits';
import { at, DEG, layers } from './levels';

// 体修功法（近身与冲击）（docs/techniques-v4.md）。新增功法写在本文件，并加入文件末尾的数组

export const BENGSHAN_FIST: TechniqueDef = {
  id: 'bengshan_fist', name: '《崩山拳》', school: 'body', role: 'core', tags: ['area'], source: 'direct',
  desc: '朝最近的敌人打出扇形拳罡，击退后撞到的敌人也会受伤', color: 0xffb300,
  levels: layers((i) => ({
    attack: {
      kind: 'sweep', damage: at([10, 15, 21, 28, 38], i), cooldownMs: at([1200, 1150, 1100, 1050, 1000], i),
      range: at([115, 125, 135, 145, 160], i), arcRad: 90 * DEG, knockback: 45,
      collide: { radius: 30, damageMul: 0.25 },
    },
    hpDamagePct: at([0.08, 0.09, 0.1, 0.11, 0.12], i),
  })),
};

export const HANDI_STOMP: TechniqueDef = {
  id: 'handi_stomp', name: '《撼地践踏》', school: 'body', role: 'aux', tags: ['area'], source: 'direct',
  desc: '重踏地面向四周冲击，命中的敌人减速 50%', color: 0xd84315,
  levels: layers((i) => ({
    attack: {
      kind: 'pulse', damage: at([12, 17, 23, 31, 42], i), cooldownMs: at([2800, 2600, 2400, 2200, 2000], i),
      radius: at([120, 135, 150, 165, 185], i),
    },
    debuff: { slowPct: 0.5, slowMs: 1500 },
  })),
};

export const JINGJI_ARMOR: TechniqueDef = {
  id: 'jingji_armor', name: '《荆棘铁衣》', school: 'body', role: 'aux', tags: ['passive'], source: 'counter',
  desc: '每次受到伤害，对周围敌人反震（带气血系数）', color: 0xd84315,
  levels: layers((i) => ({
    counter: { damage: at([10, 15, 22, 30, 40], i), radius: at([105, 115, 125, 135, 150], i), intervalMs: 350, hpPct: 0.1 },
  })),
};

export const JINZHONG_SHIELD: TechniqueDef = {
  id: 'jinzhong_shield', name: '《金钟罩》', school: 'body', role: 'aux', tags: ['shield', 'passive'], source: 'counter',
  desc: '常驻减伤，定时生成护盾；护盾破裂时向周围 120 像素反震', color: 0xffb300,
  levels: layers((i) => ({
    stats: { damageReductionPct: at([0.08, 0.11, 0.14, 0.17, 0.20], i) },
    timedShield: { amount: at([15, 22, 30, 40, 55], i), intervalMs: at([7000, 6500, 6000, 5500, 5000], i),
      breakDamage: at([20, 30, 42, 56, 75], i), breakRadius: 120, maxTargets: 30 },
  })),
};

export const LIEDI_GALE: TechniqueDef = {
  id: 'liedi_gale', name: '《裂地罡风》', school: 'body', role: 'aux', tags: ['missile'], source: 'direct',
  desc: '推出宽 70 的慢速冲击波，飞至 260 像素时在半径 75 内炸裂；同屏最多三道', color: 0xd84315,
  levels: layers((i) => ({ attack: {
    kind: 'projectile', damage: at([11, 16, 22, 30, 40], i), cooldownMs: at([3000, 2800, 2600, 2400, 2200], i),
    count: 1, pierce: LIMITS.maxEnemies, speed: 180, range: 260, spreadRad: 0,
    wave: { width: 70, burstDamage: at([15, 22, 30, 40, 55], i), burstRadius: 75, maxActive: 3 },
  } })),
};

export const BUMIE_BODY: TechniqueDef = {
  id: 'bumie_body', name: '《不灭战躯》', school: 'body', role: 'aux', tags: ['passive'], source: 'trigger',
  desc: '提高气血上限与每秒回复，气血低于 40% 时本功法回复翻倍，仍受全局回复上限', color: 0xfff8e1,
  levels: layers((i) => ({ stats: { maxHp: at([25, 50, 80, 115, 160], i), regenPerSec: at([1, 1.5, 2.2, 3, 4], i) },
    lowHpRegen: { threshold: 0.4, multiplier: 2 } })),
};

export const ZHENYU_AWE: TechniqueDef = {
  id: 'zhenyu_awe', name: '《镇狱威压》', school: 'body', role: 'aux', tags: ['aura'], source: 'trigger',
  desc: '周围 160 像素内减速、降低接触伤害并提高受到的伤害；首领减速减半', color: 0xffb300,
  levels: layers((i) => ({
    attack: { kind: 'aura', damage: 0, tickMs: 250, radius: 160, bossSlowMul: 0.5, maxTargets: 30 },
    debuff: { slowPct: at([0.12, 0.16, 0.20, 0.24, 0.28], i), slowMs: 300,
      contactCutPct: at([0.08, 0.11, 0.14, 0.17, 0.20], i), contactCutMs: 300,
      vulnPct: at([0.08, 0.12, 0.16, 0.20, 0.25], i), vulnMs: 300 },
  })),
};

export const XUANFENG_HAMMER: TechniqueDef = {
  id: 'xuanfeng_hammer', name: '《旋风铁锤》', school: 'body', role: 'aux', tags: ['orbit'], source: 'direct',
  desc: '沉重气血锤绕身缓慢旋转，命中时击退敌人', color: 0xffb300,
  levels: layers((i) => ({
    attack: {
      kind: 'orbit', damage: at([14, 20, 28, 38, 50], i), count: at([2, 2, 3, 3, 4], i),
      radius: 95, angularSpeed: 110 * DEG, hitIntervalMs: 600,
      knockback: 30, knockbackIntervalMs: 600,
    },
  })),
};

export const HONGLU_BLOOD_AURA: TechniqueDef = {
  id: 'honglu_blood_aura', name: '《烘炉血气》', school: 'body', role: 'aux', tags: ['aura'], source: 'direct',
  desc: '脚下常驻灼热气场，每 0.5 秒炙烤场内敌人（带气血系数）', color: 0xd84315,
  levels: layers((i) => ({
    attack: {
      kind: 'aura', damage: at([6, 9, 13, 18, 24], i), tickMs: 500,
      radius: at([90, 100, 110, 120, 135], i),
    },
    hpDamagePct: 0.03,
  })),
};

export const JIANGANG_LIETIAN_FIST: TechniqueDef = {
  id: 'jiangang_lietian_fist', name: '《剑罡裂天拳》', school: 'body', role: 'link', tags: ['passive'], source: 'direct',
  desc: '崩山拳挥出时边缘射出3道扇形剑芒；拳罡与剑芒每命中同一精英或首领，下一拳对其伤害提高', color: 0xffd54f,
  link: { main: 'body', sub: 'sword' },
  levels: layers((i) => ({
    jiangang: {
      rayDamage: at([12, 17, 23, 31, 42], i),
      bonusPerStack: at([0.08, 0.10, 0.12, 0.14, 0.16], i),
      maxStacks: 8,
      durationMs: 4000,
      rayRange: 240,
      rayCount: 3,
    },
  })),
};

export const FUGU_HUAXUE_PALM: TechniqueDef = {
  id: 'fugu_huaxue_palm', name: '《腐骨化血掌》', school: 'body', role: 'link', tags: ['passive'], source: 'trigger',
  desc: '体修范围与反震功法命中时叠毒；拳罡击退敌人在滑行路径上留下毒液带；站在毒液带或周围有染毒敌人每秒回复气血', color: 0x7cb342,
  link: { main: 'body', sub: 'poison' },
  levels: layers((i) => ({
    poison: { stacks: at([2, 3, 3, 4, 5], i) },
    fuguPalm: {
      poisonStacks: at([2, 3, 3, 4, 5], i),
      trailDamage: at([8, 12, 16, 22, 30], i),
      trailDurationMs: 2500,
      trailTickMs: 500,
      trailRadius: 35,
      maxTrailsPerWave: 4,
      healPerSec: at([1.0, 1.5, 2.0, 2.5, 3.5], i),
      healRadius: 180,
    },
  })),
};

export const BODY_TECHNIQUES: readonly TechniqueDef[] = [
  BENGSHAN_FIST, HANDI_STOMP, JINGJI_ARMOR, JINZHONG_SHIELD, LIEDI_GALE, BUMIE_BODY, ZHENYU_AWE,
  XUANFENG_HAMMER, HONGLU_BLOOD_AURA, JIANGANG_LIETIAN_FIST, FUGU_HUAXUE_PALM,
];
