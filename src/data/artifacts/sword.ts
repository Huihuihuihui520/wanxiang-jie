import { buildLevels } from './levels';
import type { ArtifactDef } from './types';

// 剑修法宝

export const QINGGANG_SWORD: ArtifactDef = {
  id: 'qinggang_sword',
  name: '青罡竹剑',
  school: 'sword',
  desc: '飞剑射向最近的敌人',
  tags: ['sword'],
  color: 0x7ee0a0,
  // 第 1、5 级沿用原 8 级表的第 1、8 级，中间插值
  levels: buildLevels(
    { kind: 'projectile', damage: 14, cooldownMs: 900, count: 1, pierce: 1, speed: 700, range: 520, spreadRad: 0.18 },
    { kind: 'projectile', damage: 28, cooldownMs: 600, count: 5, pierce: 3, speed: 850, range: 680, spreadRad: 0.18 },
    { spreadRad: 2 },
  ),
  spirit: { name: '分裂', desc: '主法宝发射与环绕数量增加', levels: [1, 1, 2, 2, 3].map((n) => ({ countAdd: n })) },
};

export const LIUGUANG_SWORD_BOX: ArtifactDef = {
  id: 'liuguang_sword_box',
  name: '流光剑匣',
  school: 'sword',
  desc: '飞剑环绕周身',
  tags: ['sword'],
  color: 0x9be7ff,
  levels: buildLevels(
    { kind: 'orbit', damage: 6, count: 2, radius: 90, angularSpeed: 3.0, hitIntervalMs: 500 },
    { kind: 'orbit', damage: 16, count: 5, radius: 120, angularSpeed: 4.0, hitIntervalMs: 350 },
    { angularSpeed: 2 },
  ),
  spirit: { name: '穿刃', desc: '主法宝飞剑穿透次数增加', levels: [1, 1, 2, 2, 3].map((n) => ({ pierceAdd: n })) },
};

export const JINGHONG_SWORD_PILL: ArtifactDef = {
  id: 'jinghong_sword_pill',
  name: '惊鸿剑丸',
  school: 'sword',
  desc: '高速穿透剑丸，概率麻痹',
  tags: ['sword'],
  color: 0xe0f0ff,
  onHit: [{ status: 'paralyze', chance: 0.2, value: 400 }],
  levels: buildLevels(
    { kind: 'projectile', damage: 16, cooldownMs: 1400, count: 1, pierce: 2, speed: 1100, range: 700, spreadRad: 0.1 },
    { kind: 'projectile', damage: 40, cooldownMs: 1000, count: 2, pierce: 6, speed: 1300, range: 820, spreadRad: 0.1 },
    { spreadRad: 2 },
  ),
  spirit: {
    name: '惊鸿', desc: '主法宝命中时概率麻痹目标',
    levels: [0.15, 0.2, 0.25, 0.3, 0.35].map((chance) => ({
      triggers: [{ on: 'hit', chance, effect: { kind: 'applyStatus', status: 'paralyze', value: 400 } }],
    })),
  },
};

export const SUIXING_SWORD_AURA: ArtifactDef = {
  id: 'suixing_sword_aura',
  name: '碎星剑芒',
  school: 'sword',
  desc: '周身爆发剑气，概率破甲',
  tags: ['sword'],
  color: 0xc6f6d5,
  onHit: [{ status: 'armorBreak', chance: 0.3, value: 2000 }],
  levels: buildLevels(
    { kind: 'pulse', damage: 12, cooldownMs: 1800, radius: 140 },
    { kind: 'pulse', damage: 30, cooldownMs: 1200, radius: 220 },
  ),
  spirit: {
    name: '碎星', desc: '主法宝暴击时向四周迸发剑气',
    levels: [2, 2, 3, 3, 4].map((count) => ({
      triggers: [{
        on: 'hit', when: { crit: true }, cooldownMs: 300,
        effect: { kind: 'burst', count, damagePerLevel: 8, range: 260, speed: 600, tags: ['sword'] },
      }],
    })),
  },
};

export const SWORD_ARTIFACTS: readonly ArtifactDef[] = [
  QINGGANG_SWORD,
  LIUGUANG_SWORD_BOX,
  JINGHONG_SWORD_PILL,
  SUIXING_SWORD_AURA,
];
