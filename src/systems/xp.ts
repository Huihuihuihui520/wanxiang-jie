// v3.1 修为经验与波末淬脉升级次数纯逻辑（不依赖 Phaser）

import type { EnemyDef } from '../data/types';

export const ENEMY_XP_REWARD = {
  small: 10,
  medium: 22,
  elite: 60,
  boss: 150,
} as const;

export const MIN_WAVE_UPGRADES = 1;
export const MAX_WAVE_UPGRADES = 3;

export interface XpState {
  level: number;
  xp: number;
  waveLevelUps: number;
}

export interface XpGainResult {
  readonly gained: number;
  readonly leveledUp: number;
  readonly nextLevel: number;
}

export function createXpState(): XpState {
  return { level: 1, xp: 0, waveLevelUps: 0 };
}

/** 升级所需修为公式：40 + (lv - 1) * 35 */
export function xpForLevel(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return 40 + (lv - 1) * 35;
}

/** 按怪物分级获取修为奖励（10 / 22 / 60 / 150） */
export function getEnemyXp(def: Pick<EnemyDef, 'kind' | 'isElite' | 'isBoss' | 'xpDrop'>): number {
  if (def.xpDrop !== undefined) return def.xpDrop;
  if (def.isBoss) return ENEMY_XP_REWARD.boss;
  if (def.isElite) return ENEMY_XP_REWARD.elite;
  if (
    def.kind === 'shooter' ||
    def.kind === 'tank' ||
    def.kind === 'splitter' ||
    def.kind === 'tri_shooter' ||
    def.kind === 'bomber' ||
    def.kind === 'warden'
  ) {
    return ENEMY_XP_REWARD.medium;
  }
  return ENEMY_XP_REWARD.small;
}

/** 结算击杀修为并自动连升（溢出经验保留） */
export function addXp(state: XpState, amount: number): XpGainResult {
  const gained = Math.max(0, Math.floor(amount));
  if (gained <= 0) return { gained: 0, leveledUp: 0, nextLevel: state.level };
  state.xp += gained;
  let leveledUp = 0;
  while (state.xp >= xpForLevel(state.level)) {
    state.xp -= xpForLevel(state.level);
    state.level += 1;
    leveledUp += 1;
    state.waveLevelUps += 1;
  }
  return { gained, leveledUp, nextLevel: state.level };
}

/** 本波末淬脉升级次数：保底 1 次，本波每升 1 级 +1 次，单波上限 3 次 */
export function calcWaveUpgradeCount(waveLevelUps: number): number {
  return Math.min(MAX_WAVE_UPGRADES, MIN_WAVE_UPGRADES + Math.max(0, Math.floor(waveLevelUps)));
}

/** 结算本波末升级次数并清零本波升级计数（保留当前等级与溢出修为） */
export function consumeWaveUpgradeCount(state: XpState): number {
  const count = calcWaveUpgradeCount(state.waveLevelUps);
  state.waveLevelUps = 0;
  return count;
}

export function resetWaveXpCounter(state: XpState): void {
  state.waveLevelUps = 0;
}
