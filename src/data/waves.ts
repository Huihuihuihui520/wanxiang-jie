// v2.0 全部 9 种敌怪生态与第 1~20 波完整配置（含第 4/9/14 劫波破境赐法与第 20 波双阶段 Boss）

import type { EnemyDef, EnemyKind, WaveDef } from './types';

export const BREAKTHROUGH_WAVES = new Set<number>([4, 9, 14]);

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  grunt: {
    kind: 'grunt', name: '妖卒', hp: 28, speed: 84, radius: 14,
    contactDamage: 8, orbDrop: 1, color: 0x94a3b8, isElite: false,
  },
  rusher: {
    kind: 'rusher', name: '疾狼', hp: 26, speed: 132, radius: 12,
    contactDamage: 10, orbDrop: 1, color: 0xf59e0b, isElite: false,
  },
  shooter: {
    kind: 'shooter', name: '瘴妖', hp: 62, speed: 74, radius: 15,
    contactDamage: 9, orbDrop: 2, color: 0xa855f7, isElite: false,
    initialAiTimerMs: 1300, shootCooldownMs: 2200, bulletSpeed: 200, bulletRadius: 7, bulletDamage: 10,
  },
  charger_elite: {
    kind: 'charger_elite', name: '狂牛精', hp: 260, speed: 92, radius: 22,
    contactDamage: 16, orbDrop: 6, color: 0xdc2626, isElite: true, knockbackResist: 0.35,
    initialAiTimerMs: 2000, telegraphMs: 700, chargeWidth: 46,
    chargeTriggerRange: 520, chargeDistance: 380, chargeSpeed: 540, chargeCooldownMs: 3200,
  },
  tank: {
    kind: 'tank', name: '玄甲龟妖', hp: 165, speed: 55, radius: 22,
    contactDamage: 14, orbDrop: 3, color: 0x0d9488, isElite: false, knockbackResist: 0.15,
  },
  splitter: {
    kind: 'splitter', name: '裂身魅', hp: 105, speed: 82, radius: 18,
    contactDamage: 12, orbDrop: 2, color: 0xec4899, isElite: false, splitCount: 2,
  },
  split_mini: {
    kind: 'split_mini', name: '魅影幼体', hp: 32, speed: 126, radius: 10,
    contactDamage: 8, orbDrop: 1, color: 0xf472b6, isElite: false,
  },
  teleporter_elite: {
    kind: 'teleporter_elite', name: '瞬影妖将', hp: 210, speed: 88, radius: 18,
    contactDamage: 16, orbDrop: 6, color: 0x6366f1, isElite: true, knockbackResist: 0.4,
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
  { wave: 1, realmName: '炼气期', hpMultiplier: 1.0, damageMultiplier: 1.0, orbMultiplier: 1.0, tierWeights: [100, 0, 0, 0],
    groups: [{ kind: 'grunt', intervalMs: 1500, count: 2, total: 16 }] },
  { wave: 2, realmName: '炼气期', hpMultiplier: 1.18, damageMultiplier: 1.08, orbMultiplier: 1.05, tierWeights: [100, 0, 0, 0],
    groups: [{ kind: 'grunt', intervalMs: 1400, count: 2, total: 16 }, { kind: 'rusher', intervalMs: 2500, count: 1, total: 6, startDelayMs: 1800 }] },
  { wave: 3, realmName: '炼气期', hpMultiplier: 1.4, damageMultiplier: 1.15, orbMultiplier: 1.1, tierWeights: [100, 0, 0, 0],
    groups: [{ kind: 'grunt', intervalMs: 1350, count: 2, total: 16 }, { kind: 'rusher', intervalMs: 2300, count: 2, total: 8, startDelayMs: 1500 }, { kind: 'shooter', intervalMs: 3200, count: 1, total: 4, startDelayMs: 2000 }] },
  { wave: 4, realmName: '筑基劫', hpMultiplier: 1.9, damageMultiplier: 1.35, orbMultiplier: 1.25, tierWeights: [80, 20, 0, 0],
    groups: [{ kind: 'grunt', intervalMs: 1250, count: 2, total: 18 }, { kind: 'rusher', intervalMs: 2100, count: 2, total: 8, startDelayMs: 1200 }, { kind: 'shooter', intervalMs: 2800, count: 1, total: 6, startDelayMs: 2000 }, { kind: 'charger_elite', intervalMs: 9000, count: 1, total: 2, startDelayMs: 2500 }] },
  { wave: 5, realmName: '筑基期', hpMultiplier: 2.2, damageMultiplier: 1.45, orbMultiplier: 1.25, tierWeights: [65, 32, 3, 0],
    groups: [{ kind: 'grunt', intervalMs: 1200, count: 2, total: 16 }, { kind: 'rusher', intervalMs: 2000, count: 2, total: 10, startDelayMs: 1000 }, { kind: 'shooter', intervalMs: 2600, count: 1, total: 6, startDelayMs: 1800 }, { kind: 'tank', intervalMs: 4200, count: 1, total: 4, startDelayMs: 3000 }] },
  { wave: 6, realmName: '筑基期', hpMultiplier: 2.6, damageMultiplier: 1.55, orbMultiplier: 1.3, tierWeights: [65, 32, 3, 0],
    groups: [{ kind: 'grunt', intervalMs: 1150, count: 2, total: 16 }, { kind: 'rusher', intervalMs: 1900, count: 2, total: 10, startDelayMs: 1000 }, { kind: 'shooter', intervalMs: 2400, count: 2, total: 8, startDelayMs: 1500 }, { kind: 'tank', intervalMs: 3600, count: 1, total: 6, startDelayMs: 2400 }] },
  { wave: 7, realmName: '筑基期', hpMultiplier: 3.0, damageMultiplier: 1.65, orbMultiplier: 1.35, tierWeights: [65, 32, 3, 0],
    groups: [{ kind: 'grunt', intervalMs: 1100, count: 3, total: 18 }, { kind: 'rusher', intervalMs: 1850, count: 2, total: 12, startDelayMs: 900 }, { kind: 'shooter', intervalMs: 2300, count: 2, total: 8, startDelayMs: 1400 }, { kind: 'tank', intervalMs: 3200, count: 1, total: 6, startDelayMs: 2000 }, { kind: 'charger_elite', intervalMs: 12000, count: 1, total: 1, startDelayMs: 4500 }] },
  { wave: 8, realmName: '筑基期', hpMultiplier: 3.5, damageMultiplier: 1.75, orbMultiplier: 1.4, tierWeights: [65, 32, 3, 0],
    groups: [{ kind: 'grunt', intervalMs: 1050, count: 3, total: 18 }, { kind: 'rusher', intervalMs: 1750, count: 2, total: 12, startDelayMs: 900 }, { kind: 'shooter', intervalMs: 2150, count: 2, total: 10, startDelayMs: 1400 }, { kind: 'tank', intervalMs: 3000, count: 2, total: 8, startDelayMs: 2000 }, { kind: 'charger_elite', intervalMs: 9500, count: 1, total: 2, startDelayMs: 3500 }] },
  { wave: 9, realmName: '金丹劫', hpMultiplier: 4.5, damageMultiplier: 2.0, orbMultiplier: 1.55, tierWeights: [45, 45, 10, 0],
    groups: [{ kind: 'grunt', intervalMs: 1050, count: 3, total: 18 }, { kind: 'rusher', intervalMs: 1700, count: 2, total: 12, startDelayMs: 800 }, { kind: 'shooter', intervalMs: 2000, count: 2, total: 10, startDelayMs: 1200 }, { kind: 'tank', intervalMs: 2900, count: 2, total: 9, startDelayMs: 1800 }, { kind: 'charger_elite', intervalMs: 7500, count: 1, total: 3, startDelayMs: 2500 }] },
  { wave: 10, realmName: '金丹期', hpMultiplier: 5.2, damageMultiplier: 2.15, orbMultiplier: 1.55, tierWeights: [35, 45, 18, 2],
    groups: [{ kind: 'grunt', intervalMs: 1000, count: 3, total: 18 }, { kind: 'rusher', intervalMs: 1650, count: 2, total: 12, startDelayMs: 800 }, { kind: 'shooter', intervalMs: 2000, count: 2, total: 10, startDelayMs: 1200 }, { kind: 'tank', intervalMs: 3100, count: 2, total: 6, startDelayMs: 1800 }, { kind: 'splitter', intervalMs: 2700, count: 1, total: 8, startDelayMs: 2000 }] },
  { wave: 11, realmName: '金丹期', hpMultiplier: 6.0, damageMultiplier: 2.3, orbMultiplier: 1.6, tierWeights: [35, 45, 18, 2],
    groups: [{ kind: 'grunt', intervalMs: 980, count: 3, total: 18 }, { kind: 'rusher', intervalMs: 1600, count: 3, total: 14, startDelayMs: 800 }, { kind: 'shooter', intervalMs: 1900, count: 2, total: 10, startDelayMs: 1100 }, { kind: 'tank', intervalMs: 2900, count: 2, total: 8, startDelayMs: 1600 }, { kind: 'splitter', intervalMs: 2500, count: 2, total: 8, startDelayMs: 1800 }] },
  { wave: 12, realmName: '金丹期', hpMultiplier: 6.9, damageMultiplier: 2.45, orbMultiplier: 1.65, tierWeights: [35, 45, 18, 2],
    groups: [{ kind: 'grunt', intervalMs: 950, count: 3, total: 20 }, { kind: 'rusher', intervalMs: 1550, count: 3, total: 14, startDelayMs: 700 }, { kind: 'shooter', intervalMs: 1850, count: 2, total: 12, startDelayMs: 1000 }, { kind: 'tank', intervalMs: 2800, count: 2, total: 8, startDelayMs: 1500 }, { kind: 'splitter', intervalMs: 2400, count: 2, total: 10, startDelayMs: 1600 }] },
  { wave: 13, realmName: '金丹期', hpMultiplier: 7.8, damageMultiplier: 2.6, orbMultiplier: 1.75, tierWeights: [35, 45, 18, 2],
    groups: [{ kind: 'grunt', intervalMs: 920, count: 3, total: 20 }, { kind: 'rusher', intervalMs: 1500, count: 3, total: 16, startDelayMs: 700 }, { kind: 'shooter', intervalMs: 1800, count: 2, total: 12, startDelayMs: 1000 }, { kind: 'tank', intervalMs: 2600, count: 2, total: 8, startDelayMs: 1400 }, { kind: 'splitter', intervalMs: 2300, count: 2, total: 10, startDelayMs: 1500 }, { kind: 'charger_elite', intervalMs: 9500, count: 1, total: 2, startDelayMs: 3000 }] },
  { wave: 14, realmName: '元婴劫', hpMultiplier: 9.5, damageMultiplier: 2.9, orbMultiplier: 1.9, tierWeights: [25, 45, 25, 5],
    groups: [{ kind: 'grunt', intervalMs: 900, count: 3, total: 18 }, { kind: 'rusher', intervalMs: 1450, count: 3, total: 14, startDelayMs: 700 }, { kind: 'shooter', intervalMs: 1750, count: 2, total: 12, startDelayMs: 1000 }, { kind: 'tank', intervalMs: 2500, count: 2, total: 8, startDelayMs: 1400 }, { kind: 'splitter', intervalMs: 2200, count: 2, total: 10, startDelayMs: 1500 }, { kind: 'charger_elite', intervalMs: 10000, count: 1, total: 2, startDelayMs: 2500 }, { kind: 'teleporter_elite', intervalMs: 9000, count: 1, total: 2, startDelayMs: 3500 }] },
  { wave: 15, realmName: '元婴期', hpMultiplier: 11.0, damageMultiplier: 3.1, orbMultiplier: 1.95, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'grunt', intervalMs: 880, count: 4, total: 20 }, { kind: 'rusher', intervalMs: 1400, count: 3, total: 16, startDelayMs: 600 }, { kind: 'shooter', intervalMs: 1700, count: 2, total: 12, startDelayMs: 900 }, { kind: 'tank', intervalMs: 2400, count: 2, total: 10, startDelayMs: 1300 }, { kind: 'splitter', intervalMs: 2200, count: 2, total: 10, startDelayMs: 1400 }, { kind: 'teleporter_elite', intervalMs: 9500, count: 1, total: 2, startDelayMs: 3000 }] },
  { wave: 16, realmName: '元婴期', hpMultiplier: 12.6, damageMultiplier: 3.3, orbMultiplier: 2.05, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'grunt', intervalMs: 850, count: 4, total: 22 }, { kind: 'rusher', intervalMs: 1350, count: 3, total: 16, startDelayMs: 600 }, { kind: 'shooter', intervalMs: 1650, count: 3, total: 14, startDelayMs: 900 }, { kind: 'tank', intervalMs: 2300, count: 2, total: 10, startDelayMs: 1200 }, { kind: 'splitter', intervalMs: 2100, count: 2, total: 10, startDelayMs: 1400 }, { kind: 'charger_elite', intervalMs: 9000, count: 1, total: 2, startDelayMs: 2600 }, { kind: 'teleporter_elite', intervalMs: 9500, count: 1, total: 2, startDelayMs: 3600 }] },
  { wave: 17, realmName: '元婴期', hpMultiplier: 14.4, damageMultiplier: 3.5, orbMultiplier: 2.15, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'grunt', intervalMs: 820, count: 4, total: 22 }, { kind: 'rusher', intervalMs: 1300, count: 3, total: 18, startDelayMs: 500 }, { kind: 'shooter', intervalMs: 1600, count: 3, total: 14, startDelayMs: 800 }, { kind: 'tank', intervalMs: 2200, count: 2, total: 12, startDelayMs: 1200 }, { kind: 'splitter', intervalMs: 2000, count: 2, total: 10, startDelayMs: 1300 }, { kind: 'charger_elite', intervalMs: 8500, count: 1, total: 2, startDelayMs: 2400 }, { kind: 'teleporter_elite', intervalMs: 9000, count: 1, total: 2, startDelayMs: 3400 }] },
  { wave: 18, realmName: '元婴期', hpMultiplier: 16.2, damageMultiplier: 3.7, orbMultiplier: 2.25, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'grunt', intervalMs: 800, count: 4, total: 24 }, { kind: 'rusher', intervalMs: 1250, count: 4, total: 18, startDelayMs: 500 }, { kind: 'shooter', intervalMs: 1550, count: 3, total: 16, startDelayMs: 800 }, { kind: 'tank', intervalMs: 2100, count: 2, total: 12, startDelayMs: 1100 }, { kind: 'splitter', intervalMs: 1950, count: 2, total: 12, startDelayMs: 1200 }, { kind: 'charger_elite', intervalMs: 8000, count: 1, total: 2, startDelayMs: 2200 }, { kind: 'teleporter_elite', intervalMs: 8500, count: 1, total: 2, startDelayMs: 3200 }] },
  { wave: 19, realmName: '元婴期', hpMultiplier: 18.0, damageMultiplier: 3.9, orbMultiplier: 2.4, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'grunt', intervalMs: 780, count: 4, total: 24 }, { kind: 'rusher', intervalMs: 1200, count: 4, total: 20, startDelayMs: 500 }, { kind: 'shooter', intervalMs: 1500, count: 3, total: 16, startDelayMs: 800 }, { kind: 'tank', intervalMs: 2000, count: 2, total: 12, startDelayMs: 1000 }, { kind: 'splitter', intervalMs: 1900, count: 2, total: 12, startDelayMs: 1100 }, { kind: 'charger_elite', intervalMs: 7500, count: 1, total: 3, startDelayMs: 2000 }, { kind: 'teleporter_elite', intervalMs: 8000, count: 1, total: 3, startDelayMs: 3000 }] },
  { wave: 20, realmName: '飞升大劫', hpMultiplier: 1.0, damageMultiplier: 1.0, orbMultiplier: 1.0, tierWeights: [15, 40, 35, 10],
    groups: [{ kind: 'boss_ascension', intervalMs: 1000, count: 1, total: 1, startDelayMs: 600 }] },
];
