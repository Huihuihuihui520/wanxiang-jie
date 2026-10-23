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
    { kind: 'projectile', damage: 10, cooldownMs: 900, count: 1, pierce: 0, speed: 700, range: 520, spreadRad: 0.18 },
    { kind: 'projectile', damage: 12, cooldownMs: 850, count: 1, pierce: 1, speed: 720, range: 540, spreadRad: 0.18 },
    { kind: 'projectile', damage: 12, cooldownMs: 800, count: 2, pierce: 1, speed: 740, range: 560, spreadRad: 0.18 },
    { kind: 'projectile', damage: 15, cooldownMs: 780, count: 2, pierce: 1, speed: 760, range: 580, spreadRad: 0.18 },
    { kind: 'projectile', damage: 15, cooldownMs: 740, count: 3, pierce: 2, speed: 780, range: 600, spreadRad: 0.18 },
    { kind: 'projectile', damage: 18, cooldownMs: 700, count: 3, pierce: 2, speed: 800, range: 620, spreadRad: 0.18 },
    { kind: 'projectile', damage: 20, cooldownMs: 660, count: 4, pierce: 2, speed: 820, range: 640, spreadRad: 0.18 },
    { kind: 'projectile', damage: 24, cooldownMs: 600, count: 5, pierce: 3, speed: 850, range: 680, spreadRad: 0.18 },
  ],
};

export const SWORD_ARTIFACTS: readonly ArtifactDef[] = [QINGGANG_SWORD];
