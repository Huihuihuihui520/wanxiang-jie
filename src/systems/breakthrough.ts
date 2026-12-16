// v3.0 3 次大境界破境（筑基/金丹/元婴）纯逻辑修饰器、以杀养元节流器、脱壳保命与元婴威压

import { BREAKTHROUGH_PARAMS } from '../data/breakthroughData';
import type { BreakthroughId, SkillCategory } from '../data/types';
import { ENGINE_PARAMS, type PentagonEdgeInfo } from './fiveElementEngine';

export interface BreakthroughModifiers {
  readonly meleeSwordWave: boolean;
  readonly rangedBonusPierce: number;
  readonly annihilationDamageBonus: number;
  readonly maxPressure: number;
  readonly annihilationHealAmount: number;
  readonly annihilationHealCapPerSec: number;
  readonly sameEdgeCritBonus: number;
  readonly slot0CdMul: number;
  readonly deathSavePerWave: boolean;
  readonly nascentAuraEnabled: boolean;
}

export interface BlastHealEntry {
  readonly timeMs: number;
  readonly amount: number;
}

export interface BlastHealThrottlerState {
  readonly entries: BlastHealEntry[];
}

export function computeBreakthroughModifiers(owned: readonly BreakthroughId[]): BreakthroughModifiers {
  const set = new Set<BreakthroughId>(owned);
  return {
    meleeSwordWave: set.has('BT_SWORD_WAVE'),
    rangedBonusPierce: set.has('BT_PIERCE_PLUS') ? BREAKTHROUGH_PARAMS.rangedBonusPierce : 0,
    annihilationDamageBonus: set.has('BT_BLAST_MASTER') ? BREAKTHROUGH_PARAMS.blastDamageBonus : 0,
    maxPressure: set.has('BT_DEEP_PRESSURE') ? BREAKTHROUGH_PARAMS.deepMaxPressure : ENGINE_PARAMS.defaultMaxPressure,
    annihilationHealAmount: set.has('BT_BLAST_HEAL') ? BREAKTHROUGH_PARAMS.blastHealAmount : 0,
    annihilationHealCapPerSec: set.has('BT_BLAST_HEAL') ? BREAKTHROUGH_PARAMS.blastHealCapPerSec : 0,
    sameEdgeCritBonus: set.has('BT_SAME_CRIT') ? BREAKTHROUGH_PARAMS.sameEdgeCritBonus : 0,
    slot0CdMul: set.has('BT_SLOT0_HASTE') ? BREAKTHROUGH_PARAMS.slot0CooldownMul : 1,
    deathSavePerWave: set.has('BT_DEATH_SAVE'),
    nascentAuraEnabled: set.has('BT_NASCENT_AURA'),
  };
}

/** 筑基·剑气纵横：近战挥出额外发 50% 威力穿透剑气波 */
export function calcSwordWaveDamage(primaryDamage: number): number {
  return Math.max(1, Math.round(primaryDamage * BREAKTHROUGH_PARAMS.swordWaveDamageRatio));
}

/** 筑基·穿杨破军：远程基础穿透 +1（不影响近战全穿透/术法） */
export function calcEffectivePierce(
  category: SkillCategory,
  basePierce: number,
  rangedBonusPierce: number,
): number {
  if (category !== 'ranged' || rangedBonusPierce <= 0) return basePierce;
  return basePierce + rangedBonusPierce;
}

/** 筑基·煞爆精通 + R02 连爆余震：合并湮灭爆增伤倍率 */
export function calcTotalAnnihilationDamageMul(ruleMul: number, btBonus: number): number {
  return Number((ruleMul + btBonus).toFixed(4));
}

/** 金丹·同源化极：计算指定槽位从激活同源边获得的额外会心率 */
export function getSlotSameElemCritBonus(
  slotIndex: number,
  edges: readonly PentagonEdgeInfo[],
  bonusPerEdge: number,
): number {
  if (bonusPerEdge <= 0) return 0;
  let count = 0;
  for (const e of edges) {
    if (e.active && e.kind === 'same' && (e.u === slotIndex || e.v === slotIndex)) count += 1;
  }
  return Number((count * bonusPerEdge).toFixed(4));
}

export function createBlastHealThrottler(): BlastHealThrottlerState {
  return { entries: [] };
}

export function resetBlastHealThrottler(state: BlastHealThrottlerState): void {
  state.entries.length = 0;
}

/** 金丹·以杀养元：触发湮灭爆回 2 血，1 秒滑动窗口硬上限 6 血 */
export function tryTriggerBlastHeal(
  state: BlastHealThrottlerState,
  nowMs: number,
  amount: number,
  capPerSec: number,
  hp: number,
  maxHp: number,
): { healed: number; nextHp: number } {
  if (amount <= 0 || capPerSec <= 0 || hp >= maxHp) {
    return { healed: 0, nextHp: hp };
  }

  let validStart = 0;
  while (
    validStart < state.entries.length &&
    nowMs - state.entries[validStart].timeMs >= BREAKTHROUGH_PARAMS.blastHealWindowMs
  ) {
    validStart += 1;
  }
  if (validStart > 0) state.entries.splice(0, validStart);

  let used = 0;
  for (const entry of state.entries) used += entry.amount;

  const capLeft = Math.max(0, capPerSec - used);
  const room = Math.max(0, maxHp - hp);
  const healed = Math.min(amount, capLeft, room);
  if (healed <= 0) return { healed: 0, nextHp: hp };

  state.entries.push({ timeMs: nowMs, amount: healed });
  return { healed, nextHp: hp + healed };
}

/** 元婴·脱壳保命：每波 1 次致死锁血、清屏普通敌弹、回 40% 最大生命并获 1.5s 无敌 */
export function resolveDeathSave(
  hp: number,
  maxHp: number,
  enabled: boolean,
  usedThisWave: boolean,
): { triggered: boolean; nextHp: number; invulnMs: number; clearBullets: boolean } {
  if (!enabled || usedThisWave || hp > 0) {
    return { triggered: false, nextHp: hp, invulnMs: 0, clearBullets: false };
  }
  const nextHp = Math.max(1, Math.round(maxHp * BREAKTHROUGH_PARAMS.deathSaveHealRatio));
  return {
    triggered: true,
    nextHp,
    invulnMs: BREAKTHROUGH_PARAMS.deathSaveInvulnMs,
    clearBullets: true,
  };
}

/** 元婴·元婴威压：每 8s 全屏敌怪移速 -50% 持续 3s */
export function stepNascentAura(
  timerMs: number,
  dtMs: number,
  enabled: boolean,
): { nextTimerMs: number; triggered: boolean; slowFactor: number; durationMs: number } {
  if (!enabled || dtMs <= 0) {
    return {
      nextTimerMs: timerMs,
      triggered: false,
      slowFactor: BREAKTHROUGH_PARAMS.nascentAuraSlowFactor,
      durationMs: BREAKTHROUGH_PARAMS.nascentAuraDurationMs,
    };
  }
  let next = timerMs + dtMs;
  if (next >= BREAKTHROUGH_PARAMS.nascentAuraIntervalMs) {
    next -= BREAKTHROUGH_PARAMS.nascentAuraIntervalMs;
    return {
      nextTimerMs: next,
      triggered: true,
      slowFactor: BREAKTHROUGH_PARAMS.nascentAuraSlowFactor,
      durationMs: BREAKTHROUGH_PARAMS.nascentAuraDurationMs,
    };
  }
  return {
    nextTimerMs: next,
    triggered: false,
    slowFactor: BREAKTHROUGH_PARAMS.nascentAuraSlowFactor,
    durationMs: BREAKTHROUGH_PARAMS.nascentAuraDurationMs,
  };
}
