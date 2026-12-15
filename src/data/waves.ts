// v2.0 全部 9 种敌怪生态与第 1~20 波高密度刷怪配置（含第 4/9/14 劫波破境赐法与第 20 波双阶段 Boss+护卫潮）

import type { EnemyDef, EnemyKind, WaveDef } from './types';

export const BREAKTHROUGH_WAVES = new Set<number>([4, 9, 14]);

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  grunt: {
    kind: 'grunt', name: '妖卒', hp: 22, speed: 86, radius: 14,
    contactDamage: 8, orbDrop: 1, color: 0x94a3b8, isElite: false,
  },
  rusher: {
    kind: 'rusher', name: '疾狼', hp: 20, speed: 134, radius: 12,
    contactDamage: 10, orbDrop: 1, color: 0xf59e0b, isElite: false,
  },
  shooter: {
    kind: 'shooter', name: '瘴妖', hp: 50, speed: 74, radius: 15,
    contactDamage: 9, orbDrop: 2, color: 0xa855f7, isElite: false,
    initialAiTimerMs: 1300, shootCooldownMs: 2200, bulletSpeed: 200, bulletRadius: 7, bulletDamage: 10,
  },
  charger_elite: {
    kind: 'charger_elite', name: '狂牛精', hp: 230, speed: 92, radius: 22,
    contactDamage: 16, orbDrop: 4, color: 0xdc2626, isElite: true, knockbackResist: 0.35,
    initialAiTimerMs: 2000, telegraphMs: 700, chargeWidth: 46,
    chargeTriggerRange: 520, chargeDistance: 380, chargeSpeed: 540, chargeCooldownMs: 3200,
  },
  tank: {
    kind: 'tank', name: '玄甲龟妖', hp: 135, speed: 55, radius: 22,
    contactDamage: 14, orbDrop: 2, color: 0x0d9488, isElite: false, knockbackResist: 0.15,
  },
  splitter: {
    kind: 'splitter', name: '裂身魅', hp: 85, speed: 84, radius: 18,
    contactDamage: 12, orbDrop: 2, color: 0xec4899, isElite: false, splitCount: 2,
  },
  split_mini: {
    kind: 'split_mini', name: '魅影幼体', hp: 24, speed: 126, radius: 10,
    contactDamage: 8, orbDrop: 1, color: 0xf472b6, isElite: false,
  },
  teleporter_elite: {
    kind: 'teleporter_elite', name: '瞬影妖将', hp: 185, speed: 88, radius: 18,
    contactDamage: 16, orbDrop: 4, color: 0x6366f1, isElite: true, knockbackResist: 0.4,
    initialAiTimerMs: 1800, telegraphMs: 700, teleportRange: 170, teleportCooldownMs: 3600,
    shootCooldownMs: 2400, bulletSpeed: 220, bulletRadius: 7, bulletDamage: 12,
  },
  boss_ascension: {
    kind: 'boss_ascension', name: '玄冥天尊·劫相', hp: 15000, speed: 72, radius: 34,
    contactDamage: 24, orbDrop: 30, color: 0xf43f5e, isElite: true, isBoss: true, knockbackResist: 0,
    initialAiTimerMs: 1500, telegraphMs: 700, chargeWidth: 68,
    chargeTriggerRange: 620, chargeDistance: 440, chargeSpeed: 520, chargeCooldownMs: 4200,
    shootCooldownMs: 2600, bulletSpeed: 225, bulletRadius: 8, bulletDamage: 16,
  },
};

export const MVP_WAVES: readonly WaveDef[] = [
  { wave: 1, realmName: '炼气期', hpMultiplier: 1.0, damageMultiplier: 1.0, orbMultiplier: 0.45, tierWeights: [100, 0, 0, 0],
    groups: [{ kind: 'grunt', intervalMs: 850, count: 3, total: 36 }] },
  { wave: 2, realmName: '炼气期', hpMultiplier: 1.18, damageMultiplier: 1.08, orbMultiplier: 0.48, tierWeights: [100, 0, 0, 0],
    groups: [{ kind: 'grunt', intervalMs: 800, count: 3, total: 34 }, { kind: 'rusher', intervalMs: 1500, count: 2, total: 14, startDelayMs: 1200 }] },
  { wave: 3, realmName: '炼气期', hpMultiplier: 1.4, damageMultiplier: 1.15, orbMultiplier: 0.52, tierWeights: [100, 0, 0, 0],
    groups: [{ kind: 'grunt', intervalMs: 780, count: 3, total: 36 }, { kind: 'rusher', intervalMs: 1400, count: 2, total: 18, startDelayMs: 1000 }, { kind: 'shooter', intervalMs: 2200, count: 2, total: 8, startDelayMs: 1500 }] },
  { wave: 4, realmName: '筑基劫', hpMultiplier: 1.9, damageMultiplier: 1.35, orbMultiplier: 0.58, tierWeights: [80, 20, 0, 0],
    groups: [{ kind: 'grunt', intervalMs: 750, count: 4, total: 42 }, { kind: 'rusher', intervalMs: 1350, count: 3, total: 20, startDelayMs: 900 }, { kind: 'shooter', intervalMs: 2000, count: 2, total: 12, startDelayMs: 1400 }, { kind: 'charger_elite', intervalMs: 7000, count: 1, total: 4, startDelayMs: 2200 }] },
  { wave: 5, realmName: '筑基期', hpMultiplier: 2.2, damageMultiplier: 1.45, orbMultiplier: 0.6, tierWeights: [65, 32, 3, 0],
    groups: [{ kind: 'grunt', intervalMs: 720, count: 4, total: 44 }, { kind: 'rusher', intervalMs: 1300, count: 3, total: 24, startDelayMs: 900 }, { kind: 'shooter', intervalMs: 1900, count: 2, total: 14, startDelayMs: 1300 }, { kind: 'tank', intervalMs: 3200, count: 2, total: 8, startDelayMs: 2000 }] },
  { wave: 6, realmName: '筑基期', hpMultiplier: 2.6, damageMultiplier: 1.55, orbMultiplier: 0.64, tierWeights: [65, 32, 3, 0],
    groups: [{ kind: 'grunt', intervalMs: 700, count: 4, total: 46 }, { kind: 'rusher', intervalMs: 1250, count: 3, total: 26, startDelayMs: 800 }, { kind: 'shooter', intervalMs: 1800, count: 2, total: 16, startDelayMs: 1200 }, { kind: 'tank', intervalMs: 2900, count: 2, total: 12, startDelayMs: 1800 }] },
  { wave: 7, realmName: '筑基期', hpMultiplier: 3.0, damageMultiplier: 1.65, orbMultiplier: 0.68, tierWeights: [65, 32, 3, 0],
    groups: [{ kind: 'grunt', intervalMs: 680, count: 4, total: 48 }, { kind: 'rusher', intervalMs: 1200, count: 3, total: 28, startDelayMs: 800 }, { kind: 'shooter', intervalMs: 1750, count: 2, total: 18, startDelayMs: 1100 }, { kind: 'tank', intervalMs: 2700, count: 2, total: 12, startDelayMs: 1600 }, { kind: 'charger_elite', intervalMs: 8500, count: 1, total: 3, startDelayMs: 3000 }] },
  { wave: 8, realmName: '筑基期', hpMultiplier: 3.5, damageMultiplier: 1.75, orbMultiplier: 0.72, tierWeights: [65, 32, 3, 0],
    groups: [{ kind: 'grunt', intervalMs: 660, count: 5, total: 50 }, { kind: 'rusher', intervalMs: 1150, count: 3, total: 30, startDelayMs: 800 }, { kind: 'shooter', intervalMs: 1700, count: 3, total: 20, startDelayMs: 1100 }, { kind: 'tank', intervalMs: 2500, count: 2, total: 14, startDelayMs: 1600 }, { kind: 'charger_elite', intervalMs: 7500, count: 1, total: 4, startDelayMs: 2600 }] },
  { wave: 9, realmName: '金丹劫', hpMultiplier: 4.5, damageMultiplier: 2.0, orbMultiplier: 0.78, tierWeights: [45, 45, 10, 0],
    groups: [{ kind: 'grunt', intervalMs: 650, count: 5, total: 52 }, { kind: 'rusher', intervalMs: 1100, count: 4, total: 32, startDelayMs: 700 }, { kind: 'shooter', intervalMs: 1650, count: 3, total: 22, startDelayMs: 1000 }, { kind: 'tank', intervalMs: 2400, count: 2, total: 16, startDelayMs: 1500 }, { kind: 'charger_elite', intervalMs: 6500, count: 2, total: 6, startDelayMs: 2200 }] },
  { wave: 10, realmName: '金丹期', hpMultiplier: 5.2, damageMultiplier: 2.15, orbMultiplier: 0.8, tierWeights: [35, 45, 18, 2],
    groups: [{ kind: 'grunt', intervalMs: 640, count: 5, total: 54 }, { kind: 'rusher', intervalMs: 1080, count: 4, total: 34, startDelayMs: 700 }, { kind: 'shooter', intervalMs: 1600, count: 3, total: 22, startDelayMs: 1000 }, { kind: 'tank', intervalMs: 2400, count: 2, total: 12, startDelayMs: 1400 }, { kind: 'splitter', intervalMs: 1900, count: 2, total: 16, startDelayMs: 1500 }] },
  { wave: 11, realmName: '金丹期', hpMultiplier: 6.0, damageMultiplier: 2.3, orbMultiplier: 0.84, tierWeights: [35, 45, 18, 2],
    groups: [{ kind: 'grunt', intervalMs: 620, count: 5, total: 56 }, { kind: 'rusher', intervalMs: 1050, count: 4, total: 36, startDelayMs: 600 }, { kind: 'shooter', intervalMs: 1550, count: 3, total: 24, startDelayMs: 900 }, { kind: 'tank', intervalMs: 2300, count: 2, total: 14, startDelayMs: 1400 }, { kind: 'splitter', intervalMs: 1850, count: 2, total: 18, startDelayMs: 1400 }] },
  { wave: 12, realmName: '金丹期', hpMultiplier: 6.9, damageMultiplier: 2.45, orbMultiplier: 0.88, tierWeights: [35, 45, 18, 2],
    groups: [{ kind: 'grunt', intervalMs: 600, count: 5, total: 58 }, { kind: 'rusher', intervalMs: 1020, count: 4, total: 38, startDelayMs: 600 }, { kind: 'shooter', intervalMs: 1500, count: 3, total: 26, startDelayMs: 900 }, { kind: 'tank', intervalMs: 2200, count: 2, total: 16, startDelayMs: 1300 }, { kind: 'splitter', intervalMs: 1800, count: 2, total: 20, startDelayMs: 1300 }] },
  { wave: 13, realmName: '金丹期', hpMultiplier: 7.8, damageMultiplier: 2.6, orbMultiplier: 0.92, tierWeights: [35, 45, 18, 2],
    groups: [{ kind: 'grunt', intervalMs: 580, count: 5, total: 60 }, { kind: 'rusher', intervalMs: 1000, count: 4, total: 40, startDelayMs: 600 }, { kind: 'shooter', intervalMs: 1450, count: 3, total: 28, startDelayMs: 900 }, { kind: 'tank', intervalMs: 2100, count: 2, total: 18, startDelayMs: 1200 }, { kind: 'splitter', intervalMs: 1750, count: 3, total: 21, startDelayMs: 1200 }, { kind: 'charger_elite', intervalMs: 7500, count: 1, total: 4, startDelayMs: 2500 }] },
  { wave: 14, realmName: '元婴劫', hpMultiplier: 9.5, damageMultiplier: 2.9, orbMultiplier: 1.0, tierWeights: [25, 45, 25, 5],
    groups: [{ kind: 'grunt', intervalMs: 560, count: 5, total: 60 }, { kind: 'rusher', intervalMs: 980, count: 4, total: 40, startDelayMs: 600 }, { kind: 'shooter', intervalMs: 1400, count: 3, total: 28, startDelayMs: 800 }, { kind: 'tank', intervalMs: 2000, count: 2, total: 18, startDelayMs: 1200 }, { kind: 'splitter', intervalMs: 1700, count: 3, total: 21, startDelayMs: 1200 }, { kind: 'charger_elite', intervalMs: 7500, count: 1, total: 4, startDelayMs: 2000 }, { kind: 'teleporter_elite', intervalMs: 7500, count: 1, total: 4, startDelayMs: 3000 }] },
  { wave: 15, realmName: '元婴期', hpMultiplier: 11.0, damageMultiplier: 3.1, orbMultiplier: 1.05, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'grunt', intervalMs: 550, count: 6, total: 66 }, { kind: 'rusher', intervalMs: 950, count: 4, total: 44, startDelayMs: 500 }, { kind: 'shooter', intervalMs: 1350, count: 3, total: 30, startDelayMs: 800 }, { kind: 'tank', intervalMs: 1950, count: 3, total: 21, startDelayMs: 1100 }, { kind: 'splitter', intervalMs: 1650, count: 3, total: 24, startDelayMs: 1100 }, { kind: 'teleporter_elite', intervalMs: 7500, count: 1, total: 4, startDelayMs: 2500 }] },
  { wave: 16, realmName: '元婴期', hpMultiplier: 12.6, damageMultiplier: 3.3, orbMultiplier: 1.1, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'grunt', intervalMs: 540, count: 6, total: 72 }, { kind: 'rusher', intervalMs: 920, count: 4, total: 44, startDelayMs: 500 }, { kind: 'shooter', intervalMs: 1300, count: 4, total: 32, startDelayMs: 800 }, { kind: 'tank', intervalMs: 1900, count: 3, total: 21, startDelayMs: 1100 }, { kind: 'splitter', intervalMs: 1600, count: 3, total: 24, startDelayMs: 1100 }, { kind: 'charger_elite', intervalMs: 7000, count: 1, total: 4, startDelayMs: 2200 }, { kind: 'teleporter_elite', intervalMs: 7500, count: 1, total: 4, startDelayMs: 3200 }] },
  { wave: 17, realmName: '元婴期', hpMultiplier: 14.4, damageMultiplier: 3.5, orbMultiplier: 1.15, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'grunt', intervalMs: 520, count: 6, total: 76 }, { kind: 'rusher', intervalMs: 900, count: 5, total: 48, startDelayMs: 500 }, { kind: 'shooter', intervalMs: 1250, count: 4, total: 36, startDelayMs: 700 }, { kind: 'tank', intervalMs: 1850, count: 3, total: 24, startDelayMs: 1000 }, { kind: 'splitter', intervalMs: 1550, count: 3, total: 24, startDelayMs: 1000 }, { kind: 'charger_elite', intervalMs: 7000, count: 1, total: 4, startDelayMs: 2000 }, { kind: 'teleporter_elite', intervalMs: 7000, count: 1, total: 4, startDelayMs: 3000 }] },
  { wave: 18, realmName: '元婴期', hpMultiplier: 16.2, damageMultiplier: 3.7, orbMultiplier: 1.2, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'grunt', intervalMs: 500, count: 6, total: 80 }, { kind: 'rusher', intervalMs: 880, count: 5, total: 50, startDelayMs: 500 }, { kind: 'shooter', intervalMs: 1200, count: 4, total: 36, startDelayMs: 700 }, { kind: 'tank', intervalMs: 1800, count: 3, total: 24, startDelayMs: 1000 }, { kind: 'splitter', intervalMs: 1500, count: 3, total: 27, startDelayMs: 1000 }, { kind: 'charger_elite', intervalMs: 6500, count: 1, total: 5, startDelayMs: 2000 }, { kind: 'teleporter_elite', intervalMs: 6800, count: 1, total: 5, startDelayMs: 2800 }] },
  { wave: 19, realmName: '元婴期', hpMultiplier: 18.0, damageMultiplier: 3.9, orbMultiplier: 1.25, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'grunt', intervalMs: 480, count: 6, total: 84 }, { kind: 'rusher', intervalMs: 850, count: 5, total: 55, startDelayMs: 450 }, { kind: 'shooter', intervalMs: 1150, count: 4, total: 40, startDelayMs: 700 }, { kind: 'tank', intervalMs: 1750, count: 3, total: 27, startDelayMs: 900 }, { kind: 'splitter', intervalMs: 1450, count: 3, total: 27, startDelayMs: 900 }, { kind: 'charger_elite', intervalMs: 6000, count: 1, total: 5, startDelayMs: 1800 }, { kind: 'teleporter_elite', intervalMs: 6500, count: 1, total: 5, startDelayMs: 2600 }] },
  { wave: 20, realmName: '飞升大劫', hpMultiplier: 1.0, damageMultiplier: 1.0, orbMultiplier: 1.0, tierWeights: [15, 40, 35, 10],
    groups: [
      { kind: 'boss_ascension', intervalMs: 1000, count: 1, total: 1, startDelayMs: 600 },
      { kind: 'grunt', intervalMs: 2400, count: 3, total: 30, startDelayMs: 3000 },
      { kind: 'rusher', intervalMs: 3200, count: 2, total: 20, startDelayMs: 4500 },
      { kind: 'shooter', intervalMs: 4200, count: 2, total: 12, startDelayMs: 6000 },
    ] },
];
