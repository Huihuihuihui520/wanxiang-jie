// 阶段 1.5 敌人生态与第 1~5 波次配表（匹配初始两槽输出曲线）

import type { EnemyDef, EnemyKind, WaveDef } from './types';

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  grunt: {
    kind: 'grunt',
    name: '妖卒',
    hp: 32,
    speed: 82,
    radius: 14,
    contactDamage: 10,
    orbDrop: 1,
    color: 0x94a3b8,
    isElite: false,
  },
  rusher: {
    kind: 'rusher',
    name: '疾狼',
    hp: 28,
    speed: 128,
    radius: 12,
    contactDamage: 12,
    orbDrop: 2,
    color: 0xf59e0b,
    isElite: false,
  },
  charger_elite: {
    kind: 'charger_elite',
    name: '狂牛精',
    hp: 220,
    speed: 70,
    radius: 22,
    contactDamage: 20,
    orbDrop: 10,
    color: 0xdc2626,
    isElite: true,
    // 0.7s * 230 = 161px > 22 + 18 + 20 = 60px，纯走位稳定可躲
    telegraphMs: 700,
    chargeWidth: 44,
    chargeDistance: 280,
    chargeSpeed: 540,
    chargeCooldownMs: 3500,
  },
  shooter: {
    kind: 'shooter',
    name: '瘴妖',
    hp: 46,
    speed: 66,
    radius: 15,
    contactDamage: 10,
    orbDrop: 2,
    color: 0xa855f7,
    isElite: false,
    shootCooldownMs: 2500,
    bulletSpeed: 190,
    bulletRadius: 7,
    bulletDamage: 12,
  },
};

export const MVP_WAVES: readonly WaveDef[] = [
  {
    wave: 1,
    realmName: '炼气期',
    durationMs: 30_000,
    hpMultiplier: 1,
    groups: [
      { kind: 'grunt', intervalMs: 2100, count: 2 },
    ],
  },
  {
    wave: 2,
    realmName: '炼气期',
    durationMs: 35_000,
    hpMultiplier: 1.15,
    groups: [
      { kind: 'grunt', intervalMs: 1800, count: 2 },
      { kind: 'rusher', intervalMs: 3600, count: 1, startDelayMs: 4000 },
    ],
  },
  {
    wave: 3,
    realmName: '炼气期',
    durationMs: 40_000,
    hpMultiplier: 1.35,
    groups: [
      { kind: 'grunt', intervalMs: 1450, count: 2 },
      { kind: 'rusher', intervalMs: 3200, count: 2, startDelayMs: 2000 },
    ],
  },
  {
    wave: 4,
    realmName: '筑基劫',
    durationMs: 45_000,
    hpMultiplier: 1.55,
    groups: [
      { kind: 'grunt', intervalMs: 1400, count: 2 },
      { kind: 'rusher', intervalMs: 2400, count: 1 },
      { kind: 'charger_elite', intervalMs: 16_000, count: 1, maxTotal: 2, startDelayMs: 5000 },
    ],
  },
  {
    wave: 5,
    realmName: '筑基期',
    durationMs: 45_000,
    hpMultiplier: 1.8,
    groups: [
      { kind: 'grunt', intervalMs: 1550, count: 3 },
      { kind: 'rusher', intervalMs: 2400, count: 1 },
      { kind: 'shooter', intervalMs: 3800, count: 1, startDelayMs: 3000 },
    ],
  },
];
