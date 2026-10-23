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
  levels: [
    { kind: 'projectile', damage: 14, cooldownMs: 900, count: 1, pierce: 1, speed: 700, range: 520, spreadRad: 0.18 },
    { kind: 'projectile', damage: 16, cooldownMs: 850, count: 1, pierce: 1, speed: 720, range: 540, spreadRad: 0.18 },
    { kind: 'projectile', damage: 16, cooldownMs: 800, count: 2, pierce: 1, speed: 740, range: 560, spreadRad: 0.18 },
    { kind: 'projectile', damage: 19, cooldownMs: 780, count: 2, pierce: 2, speed: 760, range: 580, spreadRad: 0.18 },
    { kind: 'projectile', damage: 19, cooldownMs: 740, count: 3, pierce: 2, speed: 780, range: 600, spreadRad: 0.18 },
    { kind: 'projectile', damage: 22, cooldownMs: 700, count: 3, pierce: 2, speed: 800, range: 620, spreadRad: 0.18 },
    { kind: 'projectile', damage: 24, cooldownMs: 660, count: 4, pierce: 3, speed: 820, range: 640, spreadRad: 0.18 },
    { kind: 'projectile', damage: 28, cooldownMs: 600, count: 5, pierce: 3, speed: 850, range: 680, spreadRad: 0.18 },
  ],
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
};

export const SWORD_ARTIFACTS: readonly ArtifactDef[] = [
  QINGGANG_SWORD,
  LIUGUANG_SWORD_BOX,
  JINGHONG_SWORD_PILL,
  SUIXING_SWORD_AURA,
];
