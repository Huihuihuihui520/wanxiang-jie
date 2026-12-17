// v3.0 波末「8 维淬脉升级 4 选 1」纯逻辑（含灵珠刷新与词条数值格式化，不依赖 Phaser）

import { LIMITS } from '../config/limits';
import { ALL_STAT_KEYS, PLAYER_BASE, SHOP_PARAMS } from '../data/shop';
import type { ItemRarity, StatKey } from '../data/types';
import type { Rng } from './rng';
import { calcStatUpgradeValue, type PlayerStats } from './stats';
import { consumeWaveUpgradeCount, type XpState } from './xp';

export type UpgradeSource = 'wave' | 'shop';

export interface UpgradeDisplayMeta {
  readonly source: UpgradeSource;
  readonly stepIndex: number;
  readonly stepTotal: number;
}

export interface UpgradeFlowState {
  source: UpgradeSource;
  pendingWaveUpgrades: number;
  waveUpgradeTotal: number;
  shopQuenchCount: number;
  upgradeState: UpgradeState;
}

export interface StatUpgradeChoice {
  readonly key: StatKey;
  readonly rarity: ItemRarity;
  readonly delta: number;
}

export interface UpgradeState {
  choices: StatUpgradeChoice[];
  refreshCount: number;
}

const PCT_STAT_KEYS: ReadonlySet<StatKey> = new Set([
  'moveSpeedPct',
  'atkSpeedPct',
  'critRatePct',
  'lifestealPct',
]);

/** 升级界面与坊市共用的灵珠刷新费公式：4 + Math.floor(wave * 0.5) + count * 3 */
export function upgradeRefreshCost(refreshCount: number, waveNumber: number): number {
  const waveBase = Math.floor(Math.max(1, waveNumber) * 0.5);
  return SHOP_PARAMS.baseRefreshCost + waveBase + Math.max(0, refreshCount) * SHOP_PARAMS.refreshCostStep;
}

/** 坊市「灵珠淬脉」定价：30 + 20 * count */
export function shopQuenchCost(quenchCount: number): number {
  return SHOP_PARAMS.quenchBaseCost + Math.max(0, Math.floor(quenchCount)) * SHOP_PARAMS.quenchCostStep;
}

export function createUpgradeFlowState(): UpgradeFlowState {
  return {
    source: 'wave',
    pendingWaveUpgrades: 0,
    waveUpgradeTotal: 0,
    shopQuenchCount: 0,
    upgradeState: { choices: [], refreshCount: 0 },
  };
}

export function getUpgradeDisplayMeta(flow: UpgradeFlowState): UpgradeDisplayMeta {
  if (flow.source === 'shop') return { source: 'shop', stepIndex: 1, stepTotal: 1 };
  const stepTotal = Math.max(1, flow.waveUpgradeTotal);
  const stepIndex = Math.max(1, Math.min(stepTotal, stepTotal - flow.pendingWaveUpgrades + 1));
  return { source: 'wave', stepIndex, stepTotal };
}

export function beginWaveUpgradeFlow(
  flow: UpgradeFlowState,
  xpState: XpState,
  clearedWave: number,
  rng: Rng,
): UpgradeDisplayMeta {
  const count = consumeWaveUpgradeCount(xpState);
  flow.source = 'wave';
  flow.waveUpgradeTotal = count;
  flow.pendingWaveUpgrades = count;
  flow.upgradeState = createUpgradeState(rng, clearedWave);
  return getUpgradeDisplayMeta(flow);
}

export function tryBeginShopQuench(
  flow: UpgradeFlowState,
  orbs: number,
  waveNumber: number,
  rng: Rng,
): { ok: boolean; nextOrbs: number; cost: number; meta?: UpgradeDisplayMeta } {
  const cost = shopQuenchCost(flow.shopQuenchCount);
  if (orbs < cost) return { ok: false, nextOrbs: orbs, cost };
  flow.shopQuenchCount += 1;
  flow.source = 'shop';
  flow.upgradeState = createUpgradeState(rng, waveNumber);
  return { ok: true, nextOrbs: orbs - cost, cost, meta: getUpgradeDisplayMeta(flow) };
}

export function advanceAfterUpgradePick(
  flow: UpgradeFlowState,
  clearedWave: number,
  rng: Rng,
  hasBreakthrough: boolean,
): { nextPhase: 'upgrade' | 'shop' | 'breakthrough'; returnedToShop: boolean; meta?: UpgradeDisplayMeta } {
  if (flow.source === 'shop') {
    flow.source = 'wave';
    return { nextPhase: 'shop', returnedToShop: true };
  }
  flow.pendingWaveUpgrades = Math.max(0, flow.pendingWaveUpgrades - 1);
  if (flow.pendingWaveUpgrades > 0) {
    flow.upgradeState = createUpgradeState(rng, clearedWave);
    return { nextPhase: 'upgrade', returnedToShop: false, meta: getUpgradeDisplayMeta(flow) };
  }
  return { nextPhase: hasBreakthrough ? 'breakthrough' : 'shop', returnedToShop: false };
}

/** 按波次抽取升级品阶（1凡 / 2灵 / 3仙） */
export function rollUpgradeRarity(rng: Rng, waveNumber: number): ItemRarity {
  const r = rng();
  if (waveNumber <= 3) {
    if (r < 0.75) return 1;
    return r < 0.97 ? 2 : 3;
  }
  if (waveNumber <= 8) {
    if (r < 0.50) return 1;
    return r < 0.88 ? 2 : 3;
  }
  if (r < 0.30) return 1;
  return r < 0.75 ? 2 : 3;
}

/** 从 8 维主属性随机抽取 4 个不重复升级选项 */
export function rollUpgradeChoices(rng: Rng, waveNumber: number): StatUpgradeChoice[] {
  const keys = [...ALL_STAT_KEYS];
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return keys.slice(0, 4).map((key) => {
    const rarity = rollUpgradeRarity(rng, waveNumber);
    return {
      key,
      rarity,
      delta: calcStatUpgradeValue(key, rarity),
    };
  });
}

export function createUpgradeState(rng: Rng, waveNumber: number): UpgradeState {
  return {
    choices: rollUpgradeChoices(rng, waveNumber),
    refreshCount: 0,
  };
}

export function rerollUpgradeChoices(
  state: UpgradeState,
  orbs: number,
  rng: Rng,
  waveNumber: number,
): { ok: boolean; orbs: number; cost: number } {
  const cost = upgradeRefreshCost(state.refreshCount, waveNumber);
  if (orbs < cost) return { ok: false, orbs, cost };
  state.refreshCount += 1;
  state.choices = rollUpgradeChoices(rng, waveNumber);
  return { ok: true, orbs: orbs - cost, cost };
}

function formatPctNumber(pct: number): string {
  const fixed = Number(pct.toFixed(1));
  return Number.isInteger(fixed) ? `${fixed}` : `${fixed.toFixed(1)}`;
}

export function formatStatDelta(key: StatKey, delta: number): string {
  const sign = delta >= 0 ? '+' : '';
  if (PCT_STAT_KEYS.has(key)) return `${sign}${formatPctNumber(delta * 100)}%`;
  return `${sign}${Math.round(delta)}`;
}

export function formatStatValue(key: StatKey, stats: PlayerStats): string {
  switch (key) {
    case 'maxHp':
      return `${stats.maxHp}`;
    case 'armor':
      return `${Number.isInteger(stats.armor) ? stats.armor : stats.armor.toFixed(1)}`;
    case 'moveSpeedPct':
      return `${Math.round(stats.moveSpeed)} px/s`;
    case 'strength':
      return `${stats.strength}`;
    case 'spirit':
      return `${stats.spirit}`;
    case 'atkSpeedPct':
      return `${formatPctNumber(stats.atkSpeedPct * 100)}%`;
    case 'critRatePct':
      return `${formatPctNumber(stats.critRate * 100)}%`;
    case 'lifestealPct':
      return `${formatPctNumber(stats.lifestealRate * 100)}%`;
  }
}

export function formatStatAfterUpgrade(key: StatKey, delta: number, stats: PlayerStats): string {
  switch (key) {
    case 'maxHp':
      return `${Math.max(LIMITS.minPlayerMaxHp, stats.maxHp + Math.round(delta))}`;
    case 'armor': {
      const next = stats.armor + delta;
      return `${Number.isInteger(next) ? next : next.toFixed(1)}`;
    }
    case 'moveSpeedPct': {
      const nextMul = Math.max(0.4, Math.min(1.8, stats.moveSpeed / PLAYER_BASE.speed + delta));
      return `${Math.round(PLAYER_BASE.speed * nextMul)} px/s`;
    }
    case 'strength':
      return `${Math.max(0, stats.strength + Math.round(delta))}`;
    case 'spirit':
      return `${Math.max(0, stats.spirit + Math.round(delta))}`;
    case 'atkSpeedPct':
      return `${formatPctNumber((stats.atkSpeedPct + delta) * 100)}%`;
    case 'critRatePct':
      return `${formatPctNumber(Math.min(100, Math.max(0, (stats.critRate + delta) * 100)))}%`;
    case 'lifestealPct':
      return `${formatPctNumber(Math.min(100, Math.max(0, (stats.rawLifestealPct + delta) * 100)))}%`;
  }
}
