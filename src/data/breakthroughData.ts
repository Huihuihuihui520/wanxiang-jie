// v3.0 3 次大境界破境配置（筑基 W4 / 金丹 W9 / 元婴 W14，唯一真相来源：docs/v3-spec.md）

import type { BreakthroughDef, BreakthroughId } from './types';

/** 9 项大境界破境冻结数值参数 */
export const BREAKTHROUGH_PARAMS = {
  /** 筑基·剑气纵横：近战额外发一道 50% 威力穿透剑气波（isDerived = true） */
  swordWaveDamageRatio: 0.5,
  swordWaveSpeedPx: 540,
  swordWaveRangePx: 320,
  swordWaveHalfWidthPx: 22,
  swordWaveRadiusPx: 10,
  swordWaveKnockback: 70,
  /** 筑基·穿杨破军：远程基础穿透 +1 */
  rangedBonusPierce: 1,
  /** 筑基·煞爆精通：五行湮灭爆伤害 +45% */
  blastDamageBonus: 0.45,
  /** 金丹·浩瀚灵压：相生灵压上限 5 -> 8 */
  deepMaxPressure: 8,
  /** 金丹·以杀养元：触发湮灭爆回 2 血，每秒上限 6 血 */
  blastHealAmount: 2,
  blastHealCapPerSec: 6,
  blastHealWindowMs: 1000,
  /** 金丹·同源化极：每条激活同源边额外 +12% 会心率 */
  sameEdgeCritBonus: 0.12,
  /** 元婴·主阵极速：0 号主阵眼冷却 -30% */
  slot0CooldownMul: 0.7,
  /** 元婴·脱壳保命：每波 1 次致死锁血、清屏普通敌弹、回 40% 最大生命并获 1.5s 无敌 */
  deathSaveHealRatio: 0.4,
  deathSaveInvulnMs: 1500,
  /** 元婴·元婴威压：每 8s 全屏敌怪移速 -50% 持续 3s */
  nascentAuraIntervalMs: 8000,
  nascentAuraDurationMs: 3000,
  nascentAuraSlowFactor: 0.5,
} as const;

export const BREAKTHROUGHS: readonly BreakthroughDef[] = [
  {
    id: 'BT_SWORD_WAVE',
    realm: 'foundation',
    realmName: '筑基',
    triggerWave: 4,
    name: '剑气纵横',
    tag: '筑基破境 · 近战衍生',
    desc: '近战挥出时额外发出一道 50% 威力穿透剑气波（派生伤害，不触发二次连携）。',
  },
  {
    id: 'BT_PIERCE_PLUS',
    realm: 'foundation',
    realmName: '筑基',
    triggerWave: 4,
    name: '穿杨破军',
    tag: '筑基破境 · 远程穿透',
    desc: '所有远程招式基础穿透 +1，提升群体清理与连击效率。',
  },
  {
    id: 'BT_BLAST_MASTER',
    realm: 'foundation',
    realmName: '筑基',
    triggerWave: 4,
    name: '煞爆精通',
    tag: '筑基破境 · 相克爆伤',
    desc: '相克「五行湮灭爆」伤害额外 +45%。',
  },
  {
    id: 'BT_DEEP_PRESSURE',
    realm: 'core',
    realmName: '金丹',
    triggerWave: 9,
    name: '浩瀚灵压',
    tag: '金丹破境 · 灵压上限',
    desc: '相生灵压叠加层数上限由 5 层升至 8 层，蓄力一击更威猛。',
  },
  {
    id: 'BT_BLAST_HEAL',
    realm: 'core',
    realmName: '金丹',
    triggerWave: 9,
    name: '以杀养元',
    tag: '金丹破境 · 湮灭续航',
    desc: '每次触发五行湮灭爆回复 2 点气血（每秒上限回复 6 血）。',
  },
  {
    id: 'BT_SAME_CRIT',
    realm: 'core',
    realmName: '金丹',
    triggerWave: 9,
    name: '同源化极',
    tag: '金丹破境 · 同源会心',
    desc: '每条激活的同源边额外提供 +12% 会心率（双边同源可叠加至 +24%）。',
  },
  {
    id: 'BT_SLOT0_HASTE',
    realm: 'nascent',
    realmName: '元婴',
    triggerWave: 14,
    name: '主阵极速',
    tag: '元婴破境 · 主阵冷却',
    desc: '0 号主阵眼基础冷却时间 -30%（仍受冷却硬底线约束）。',
  },
  {
    id: 'BT_DEATH_SAVE',
    realm: 'nascent',
    realmName: '元婴',
    triggerWave: 14,
    name: '脱壳保命',
    tag: '元婴破境 · 致死保命',
    desc: '每波 1 次致死锁血，清空全屏普通敌弹、回 40% 最大生命并获 1.5s 无敌。',
  },
  {
    id: 'BT_NASCENT_AURA',
    realm: 'nascent',
    realmName: '元婴',
    triggerWave: 14,
    name: '元婴威压',
    tag: '元婴破境 · 全屏迟缓',
    desc: '每 8 秒震慑全屏敌怪，使其移速 -50% 持续 3 秒。',
  },
];

export const BREAKTHROUGH_BY_ID: Record<BreakthroughId, BreakthroughDef> = Object.fromEntries(
  BREAKTHROUGHS.map((b) => [b.id, b]),
) as Record<BreakthroughId, BreakthroughDef>;

export function getBreakthroughChoicesForWave(waveCleared: number): readonly BreakthroughDef[] {
  return BREAKTHROUGHS.filter((b) => b.triggerWave === waveCleared);
}
