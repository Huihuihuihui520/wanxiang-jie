import type { TechniqueDef } from '../types';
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

export const BODY_TECHNIQUES: readonly TechniqueDef[] = [BENGSHAN_FIST, HANDI_STOMP, JINGJI_ARMOR];
