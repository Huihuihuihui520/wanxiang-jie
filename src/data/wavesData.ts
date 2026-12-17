// v3.0 20 波限时生存曲线与敌怪定义（唯一真相来源：docs/v3-spec.md）

import type { EnemyDef, EnemyKind, WaveDef, WaveEnemyWeight } from './types';

export const BREAKTHROUGH_WAVES = new Set<number>([4, 9, 14]);

/** 基础敌血量倍率：Math.pow(1.18, wave - 1) */
export function calcWaveHpMultiplier(wave: number): number {
  return Math.pow(1.18, Math.max(0, wave - 1));
}

/** 基础敌攻击倍率：1 + (wave - 1) * 0.14 */
export function calcWaveAtkMultiplier(wave: number): number {
  return 1 + Math.max(0, wave - 1) * 0.14;
}

/** 敌怪移速波次成长倍率：1 + (wave - 1) * 0.025 */
export function enemyWaveSpeedMul(wave: number): number {
  return 1 + Math.max(0, wave - 1) * 0.025;
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  grunt: {
    kind: 'grunt', name: '妖卒', hp: 22, speed: 86, radius: 14,
    contactDamage: 8, orbDrop: 1, xpDrop: 10, color: 0x94a3b8, isElite: false,
  },
  rusher: {
    kind: 'rusher', name: '疾狼', hp: 20, speed: 134, radius: 12,
    contactDamage: 10, orbDrop: 1, xpDrop: 10, color: 0xf59e0b, isElite: false,
  },
  shooter: {
    kind: 'shooter', name: '瘴妖', hp: 50, speed: 74, radius: 15,
    contactDamage: 9, orbDrop: 2, xpDrop: 22, color: 0xa855f7, isElite: false,
    initialAiTimerMs: 1300, shootCooldownMs: 2200, bulletSpeed: 200, bulletRadius: 7, bulletDamage: 10,
  },
  charger_elite: {
    kind: 'charger_elite', name: '狂牛精', hp: 230, speed: 92, radius: 22,
    contactDamage: 16, orbDrop: 4, xpDrop: 60, color: 0xdc2626, isElite: true, knockbackResist: 0.35,
    initialAiTimerMs: 2000, telegraphMs: 700, chargeWidth: 46,
    chargeTriggerRange: 520, chargeDistance: 380, chargeSpeed: 540, chargeCooldownMs: 3200,
  },
  tank: {
    kind: 'tank', name: '玄甲龟妖', hp: 135, speed: 55, radius: 22,
    contactDamage: 14, orbDrop: 2, xpDrop: 22, color: 0x0d9488, isElite: false, knockbackResist: 0.15,
  },
  splitter: {
    kind: 'splitter', name: '裂身魅', hp: 85, speed: 84, radius: 18,
    contactDamage: 12, orbDrop: 2, xpDrop: 22, color: 0xec4899, isElite: false, splitCount: 2,
  },
  split_mini: {
    kind: 'split_mini', name: '魅影幼体', hp: 24, speed: 126, radius: 10,
    contactDamage: 8, orbDrop: 1, xpDrop: 10, color: 0xf472b6, isElite: false,
  },
  teleporter_elite: {
    kind: 'teleporter_elite', name: '瞬影妖将', hp: 185, speed: 88, radius: 18,
    contactDamage: 16, orbDrop: 4, xpDrop: 60, color: 0x6366f1, isElite: true, knockbackResist: 0.4,
    initialAiTimerMs: 1800, telegraphMs: 700, teleportRange: 170, teleportCooldownMs: 3600,
    shootCooldownMs: 2400, bulletSpeed: 220, bulletRadius: 7, bulletDamage: 12,
  },
  tri_shooter: {
    kind: 'tri_shooter', name: '三矢妖巫', hp: 62, speed: 76, radius: 15,
    contactDamage: 10, orbDrop: 2, xpDrop: 22, color: 0x7e22ce, isElite: false,
    initialAiTimerMs: 1400, shootCooldownMs: 2500, bulletSpeed: 215, bulletRadius: 7, bulletDamage: 11,
    fanCount: 3, fanSpreadDeg: 36,
  },
  bomber: {
    kind: 'bomber', name: '赤炎自爆煞', hp: 55, speed: 148, radius: 14,
    contactDamage: 12, orbDrop: 2, xpDrop: 22, color: 0xea580c, isElite: false,
    telegraphMs: 700, explodeTriggerRange: 78, explodeRadius: 88, explodeDamage: 22,
  },
  warden: {
    kind: 'warden', name: '玄盾石傀', hp: 190, speed: 58, radius: 22,
    contactDamage: 14, orbDrop: 3, xpDrop: 22, color: 0x0284c7, isElite: false, knockbackResist: 0.2,
    auraRadius: 180, auraSpeedBonus: 0.2, auraDamageReduction: 0.25,
  },
  boss_horn_king: {
    kind: 'boss_horn_king', name: '赤角妖王', hp: 1100, speed: 96, radius: 28,
    contactDamage: 18, orbDrop: 16, xpDrop: 150, color: 0xdc2626, isElite: true, isBoss: true, knockbackResist: 0.15,
    initialAiTimerMs: 1200, telegraphMs: 700, chargeWidth: 58,
    chargeTriggerRange: 700, chargeDistance: 460, chargeSpeed: 540, chargeCooldownMs: 2400,
    bulletSpeed: 215, bulletRadius: 7, bulletDamage: 12,
  },
  boss_thunder_lord: {
    kind: 'boss_thunder_lord', name: '天雷阵主', hp: 4200, speed: 84, radius: 30,
    contactDamage: 22, orbDrop: 22, xpDrop: 150, color: 0x6366f1, isElite: true, isBoss: true, knockbackResist: 0.1,
    initialAiTimerMs: 1200, telegraphMs: 750, teleportRange: 210, teleportCooldownMs: 3800,
    bulletSpeed: 220, bulletRadius: 7, bulletDamage: 14,
  },
  boss_twin_yang: {
    kind: 'boss_twin_yang', name: '阳煞·裂岳', hp: 5800, speed: 98, radius: 26,
    contactDamage: 24, orbDrop: 15, xpDrop: 100, color: 0xf97316, isElite: true, isBoss: true, knockbackResist: 0.1,
    initialAiTimerMs: 1000, telegraphMs: 750, chargeWidth: 62,
    chargeTriggerRange: 700, chargeDistance: 440, chargeSpeed: 540, chargeCooldownMs: 3200,
    explodeRadius: 110, explodeDamage: 22, bulletSpeed: 220, bulletRadius: 7, bulletDamage: 14,
  },
  boss_twin_yin: {
    kind: 'boss_twin_yin', name: '阴煞·蚀魂', hp: 5800, speed: 90, radius: 26,
    contactDamage: 20, orbDrop: 15, xpDrop: 100, color: 0x818cf8, isElite: true, isBoss: true, knockbackResist: 0.1,
    initialAiTimerMs: 1000, telegraphMs: 750, teleportRange: 260, teleportCooldownMs: 3800,
    shootCooldownMs: 2200, fanCount: 5, fanSpreadDeg: 64, bulletSpeed: 230, bulletRadius: 7, bulletDamage: 14,
  },
  /** Step 2 临时占位 Boss（复用狂牛精英行为，抗击退 90% => knockbackResist = 0.1） */
  boss_placeholder: {
    kind: 'boss_placeholder', name: '飞升劫主·占位', hp: 6000, speed: 120, radius: 32,
    contactDamage: 32, orbDrop: 30, xpDrop: 150, color: 0xf43f5e, isElite: true, isBoss: true, knockbackResist: 0.1,
    initialAiTimerMs: 1800, telegraphMs: 700, chargeWidth: 58,
    chargeTriggerRange: 560, chargeDistance: 400, chargeSpeed: 500, chargeCooldownMs: 3600,
  },
  boss_ascension: {
    kind: 'boss_ascension', name: '飞升劫主', hp: 22000, speed: 80, radius: 34,
    contactDamage: 26, orbDrop: 30, xpDrop: 150, color: 0xf43f5e, isElite: true, isBoss: true, knockbackResist: 0,
    initialAiTimerMs: 1500, telegraphMs: 750, chargeWidth: 68,
    chargeTriggerRange: 640, chargeDistance: 440, chargeSpeed: 520, chargeCooldownMs: 4000,
    shootCooldownMs: 2600, bulletSpeed: 225, bulletRadius: 8, bulletDamage: 15,
  },
};

export const BOSS_TWIN_FIENDS_KINDS = ['boss_twin_yang', 'boss_twin_yin'] as const;

const WAVE_DURATIONS_SEC = [
  25, 28, 32,
  45, 38, 40, 42, 45,
  55, 48, 48, 50, 50,
  60, 52, 55, 55, 55, 55,
  120,
] as const;

function tribulationBossesForWave(w: number): readonly EnemyKind[] | undefined {
  if (w === 4) return ['boss_horn_king'];
  if (w === 9) return ['boss_thunder_lord'];
  if (w === 14) return BOSS_TWIN_FIENDS_KINDS;
  return undefined;
}

function realmForWave(w: number): string {
  if (w <= 3) return '炼气期';
  if (w === 4) return '筑基劫';
  if (w <= 8) return '筑基期';
  if (w === 9) return '金丹劫';
  if (w <= 13) return '金丹期';
  if (w === 14) return '元婴劫';
  if (w <= 19) return '元婴期';
  return '飞升大劫';
}

function tierWeightsForWave(w: number): readonly [number, number, number, number] {
  if (w <= 3) return [100, 0, 0, 0];
  if (w === 4) return [80, 20, 0, 0];
  if (w <= 8) return [65, 32, 3, 0];
  if (w === 9) return [45, 45, 10, 0];
  if (w <= 13) return [35, 45, 18, 2];
  if (w === 14) return [25, 45, 25, 5];
  return [15, 40, 35, 10];
}

function poolForWave(w: number): readonly WaveEnemyWeight[] {
  if (w === 1) return [{ kind: 'grunt', weight: 100 }];
  if (w === 2) return [{ kind: 'grunt', weight: 70 }, { kind: 'rusher', weight: 30 }];
  if (w <= 4) return [{ kind: 'grunt', weight: 55 }, { kind: 'rusher', weight: 28 }, { kind: 'shooter', weight: 17 }];
  if (w === 5) {
    return [{ kind: 'grunt', weight: 42 }, { kind: 'rusher', weight: 24 }, { kind: 'shooter', weight: 18 }, { kind: 'tank', weight: 16 }];
  }
  if (w <= 7) {
    return [
      { kind: 'grunt', weight: 34 },
      { kind: 'rusher', weight: 22 },
      { kind: 'shooter', weight: 14 },
      { kind: 'tank', weight: 14 },
      { kind: 'tri_shooter', weight: 16 },
    ];
  }
  if (w <= 9) {
    return [
      { kind: 'grunt', weight: 28 },
      { kind: 'rusher', weight: 18 },
      { kind: 'shooter', weight: 12 },
      { kind: 'tank', weight: 13 },
      { kind: 'tri_shooter', weight: 14 },
      { kind: 'bomber', weight: 15 },
    ];
  }
  return [
    { kind: 'grunt', weight: 20 },
    { kind: 'rusher', weight: 15 },
    { kind: 'shooter', weight: 11 },
    { kind: 'tank', weight: 11 },
    { kind: 'splitter', weight: 11 },
    { kind: 'tri_shooter', weight: 11 },
    { kind: 'bomber', weight: 11 },
    { kind: 'warden', weight: 10 },
  ];
}

function spawnPaceForWave(w: number): {
  spawnIntervalMs: number;
  maxConcurrent: number;
  batchMin: number;
  batchMax: number;
  eliteKind?: EnemyKind;
  eliteIntervalMs?: number;
} {
  if (w <= 3) return { spawnIntervalMs: 1400, maxConcurrent: 22, batchMin: 2, batchMax: 3 };
  if (w <= 8) {
    return {
      spawnIntervalMs: 1100,
      maxConcurrent: 32,
      batchMin: 2,
      batchMax: 4,
      eliteKind: w >= 7 ? 'charger_elite' : undefined,
      eliteIntervalMs: w >= 7 ? 12000 : undefined,
    };
  }
  if (w <= 13) {
    return {
      spawnIntervalMs: 850,
      maxConcurrent: 42,
      batchMin: 3,
      batchMax: 4,
      eliteKind: w === 13 ? 'charger_elite' : undefined,
      eliteIntervalMs: w === 13 ? 11000 : undefined,
    };
  }
  if (w <= 19) {
    return {
      spawnIntervalMs: 650,
      maxConcurrent: 52,
      batchMin: 3,
      batchMax: 4,
      eliteKind: w === 14 ? undefined : (w % 2 === 0 ? 'teleporter_elite' : 'charger_elite'),
      eliteIntervalMs: w === 14 ? undefined : 9500,
    };
  }
  return { spawnIntervalMs: 12000, maxConcurrent: 24, batchMin: 3, batchMax: 3 };
}

export const V3_WAVES: readonly WaveDef[] = WAVE_DURATIONS_SEC.map((durationSec, idx) => {
  const wave = idx + 1;
  const pace = spawnPaceForWave(wave);
  if (wave === 20) {
    return {
      wave,
      realmName: realmForWave(wave),
      durationSec,
      isBossWave: true,
      hpMultiplier: 1,
      damageMultiplier: 1,
      speedMultiplier: 1,
      orbMultiplier: 1,
      spawnIntervalMs: pace.spawnIntervalMs,
      maxConcurrent: pace.maxConcurrent,
      batchMin: pace.batchMin,
      batchMax: pace.batchMax,
      tierWeights: tierWeightsForWave(wave),
      enemyPool: [{ kind: 'grunt', weight: 50 }, { kind: 'rusher', weight: 30 }, { kind: 'shooter', weight: 20 }],
    };
  }
  return {
    wave,
    realmName: realmForWave(wave),
    durationSec,
    tribulationBosses: tribulationBossesForWave(wave),
    hpMultiplier: calcWaveHpMultiplier(wave),
    damageMultiplier: calcWaveAtkMultiplier(wave),
    speedMultiplier: enemyWaveSpeedMul(wave),
    orbMultiplier: Number((0.65 + idx * 0.03).toFixed(2)),
    spawnIntervalMs: pace.spawnIntervalMs,
    maxConcurrent: pace.maxConcurrent,
    batchMin: pace.batchMin,
    batchMax: pace.batchMax,
    tierWeights: tierWeightsForWave(wave),
    enemyPool: poolForWave(wave),
    eliteKind: pace.eliteKind,
    eliteIntervalMs: pace.eliteIntervalMs,
  };
});

export const MVP_WAVES = V3_WAVES;
