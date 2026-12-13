// 阶段 1.5 敌人生态与第 1~5 波次配表（抬高血量与压迫感，控制灵珠产出）

import type { EnemyDef, EnemyKind, WaveDef } from './types';

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  grunt: {
    kind: 'grunt',
    name: '妖卒',
    hp: 52,
    speed: 88,
    radius: 14,
    contactDamage: 12,
    orbDrop: 1,
    color: 0x94a3b8,
    isElite: false,
  },
  rusher: {
    kind: 'rusher',
    name: '疾狼',
    hp: 42,
    speed: 146,
    radius: 12,
    contactDamage: 14,
    orbDrop: 2,
    color: 0xf59e0b,
    isElite: false,
  },
  charger_elite: {
    kind: 'charger_elite',
    name: '狂牛精',
    hp: 420,
    speed: 74,
    radius: 22,
    contactDamage: 24,
    orbDrop: 10,
    color: 0xdc2626,
    isElite: true,
    // 0.7s * 230 = 161px > 22 + 18 + 20 = 60px，纯走位稳定可躲
    telegraphMs: 700,
    chargeWidth: 44,
    chargeDistance: 280,
    chargeSpeed: 540,
    chargeCooldownMs: 3400,
  },
  shooter: {
    kind: 'shooter',
    name: '瘴妖',
    hp: 72,
    speed: 70,
    radius: 15,
    contactDamage: 12,
    orbDrop: 2,
    color: 0xa855f7,
    isElite: false,
    shootCooldownMs: 2400,
    bulletSpeed: 205,
    bulletRadius: 7,
    bulletDamage: 14,
  },
};

export const MVP_WAVES: readonly WaveDef[] = [
  {
    wave: 1,
    realmName: '炼气期',
    durationMs: 30_000,
    hpMultiplier: 1,
    groups: [
      { kind: 'grunt', intervalMs: 1450, count: 2 },
    ],
  },
  {
    wave: 2,
    realmName: '炼气期',
    durationMs: 35_000,
    hpMultiplier: 1.25,
    groups: [
      { kind: 'grunt', intervalMs: 1250, count: 2 },
      { kind: 'rusher', intervalMs: 3200, count: 1, startDelayMs: 3500 },
    ],
  },
  {
    wave: 3,
    realmName: '炼气期',
    durationMs: 40_000,
    hpMultiplier: 1.55,
    groups: [
      { kind: 'grunt', intervalMs: 1150, count: 3 },
      { kind: 'rusher', intervalMs: 2400, count: 2, startDelayMs: 1500 },
    ],
  },
  {
    wave: 4,
    realmName: '筑基劫',
    durationMs: 45_000,
    hpMultiplier: 1.9,
    groups: [
      { kind: 'grunt', intervalMs: 1200, count: 3 },
      { kind: 'rusher', intervalMs: 2200, count: 2 },
      { kind: 'charger_elite', intervalMs: 14_000, count: 1, maxTotal: 2, startDelayMs: 4000 },
    ],
  },
  {
    wave: 5,
    realmName: '筑基期',
    durationMs: 45_000,
    hpMultiplier: 2.3,
    groups: [
      { kind: 'grunt', intervalMs: 1150, count: 3 },
      { kind: 'rusher', intervalMs: 2200, count: 2 },
      { kind: 'shooter', intervalMs: 3400, count: 1, startDelayMs: 2500 },
    ],
  },
];
