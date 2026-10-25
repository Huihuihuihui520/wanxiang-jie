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

export const BODY_TECHNIQUES: readonly TechniqueDef[] = [
  BENGSHAN_FIST, HANDI_STOMP, JINGJI_ARMOR, JINZHONG_SHIELD, LIEDI_GALE, BUMIE_BODY, ZHENYU_AWE,
];
