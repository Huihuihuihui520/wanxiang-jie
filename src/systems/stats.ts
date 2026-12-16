// v3.0 8 维淬脉属性、24 道具修饰器、线性 EHP 护体与每秒 10 血噬灵吸血节流器（纯函数，不依赖 Phaser）

import { LIMITS } from '../config/limits';
import { ITEM_BY_ID, RULE_ITEM_PARAMS } from '../data/itemsData';
import { PILL_EFFECTS, PLAYER_BASE, STAT_UPGRADE_BASE, UPGRADE_RARITY_MULT } from '../data/shop';
import type { ItemRarity, PillKind, StatKey } from '../data/types';

export type StatUpgrades = Record<StatKey, number>;

export interface RuleModifiers {
  readonly overflowBoltOn: boolean;
  readonly annihilationRadiusMul: number;
  readonly annihilationDamageMul: number;
  readonly closeRangeDamageMul: number;
  readonly closeRangePx: number;
  readonly enemySpeedMul: number;
  readonly orbDropBonus: number;
  readonly pickupRadiusMul: number;
}

export interface PlayerStats {
  readonly maxHp: number;
  readonly armor: number;
  readonly moveSpeed: number;
  readonly strength: number;
  readonly spirit: number;
  readonly atkSpeedPct: number;
  readonly critRate: number;
  readonly rawLifestealPct: number;
  readonly lifestealRate: number;
  readonly orbDropMul: number;
  readonly pickupRadius: number;
  readonly enemySpeedMul: number;
  readonly shieldCap: number;
}

export interface LifestealThrottlerState {
  readonly timestampsMs: number[];
}

const INTEGER_STAT_KEYS: ReadonlySet<StatKey> = new Set(['maxHp', 'armor', 'strength', 'spirit']);

export function createPillCounts(): Record<PillKind, number> {
  return { physique: 0, agility: 0, spirit: 0 };
}

export function createStatUpgrades(): StatUpgrades {
  return {
    maxHp: 0,
    armor: 0,
    moveSpeedPct: 0,
    strength: 0,
    spirit: 0,
    atkSpeedPct: 0,
    critRatePct: 0,
    lifestealPct: 0,
  };
}

export function calcStatUpgradeValue(key: StatKey, rarity: ItemRarity): number {
  const raw = STAT_UPGRADE_BASE[key] * UPGRADE_RARITY_MULT[rarity];
  return INTEGER_STAT_KEYS.has(key) ? Math.round(raw) : Number(raw.toFixed(4));
}

export function applyStatUpgrade(upgrades: StatUpgrades, key: StatKey, rarity: ItemRarity): number {
  const delta = calcStatUpgradeValue(key, rarity);
  upgrades[key] = INTEGER_STAT_KEYS.has(key)
    ? upgrades[key] + delta
    : Number((upgrades[key] + delta).toFixed(4));
  return delta;
}

export function countOwnedItems(owned: Readonly<Record<string, number>>): number {
  let total = 0;
  for (const count of Object.values(owned)) total += Math.max(0, count);
  return total;
}

export function computeRuleModifiers(ownedItems: Readonly<Record<string, number>>): RuleModifiers {
  const r01 = (ownedItems.R01 ?? 0) > 0;
  const r02 = (ownedItems.R02 ?? 0) > 0;
  const r03 = (ownedItems.R03 ?? 0) > 0;
  const r04 = (ownedItems.R04 ?? 0) > 0;
  const p = RULE_ITEM_PARAMS;

  return {
    overflowBoltOn: r01,
    annihilationRadiusMul: r02 ? 1 + p.R02.annihilationRadiusBonus : 1,
    annihilationDamageMul: r02 ? 1 + p.R02.annihilationDamageBonus : 1,
    closeRangeDamageMul: r03 ? 1 + p.R03.nonDerivedDamageBonus : 1,
    closeRangePx: p.R03.closeRangePx,
    enemySpeedMul: r04 ? 1 + p.R04.enemySpeedBonus : 1,
    orbDropBonus: r04 ? p.R04.orbDropBonus : 0,
    pickupRadiusMul: r04 ? 1 + p.R04.pickupRadiusBonus : 1,
  };
}

/** 计算玩家当前 8 维淬脉属性与衍生战斗参数 */
export function computePlayerStats(
  ownedItems: Readonly<Record<string, number>>,
  upgrades: Readonly<StatUpgrades> = createStatUpgrades(),
  pills: Readonly<Record<PillKind, number>> = createPillCounts(),
): PlayerStats {
  const rules = computeRuleModifiers(ownedItems);
  let rawMaxHp = PLAYER_BASE.maxHp + upgrades.maxHp + pills.physique * PILL_EFFECTS.physiqueMaxHp;
  let rawArmor = PLAYER_BASE.armor + upgrades.armor;
  let rawMoveSpeedPct = upgrades.moveSpeedPct + pills.agility * PILL_EFFECTS.agilityMovePct;
  let rawStrength = PLAYER_BASE.strength + upgrades.strength + pills.spirit * 2;
  let rawSpirit = PLAYER_BASE.spirit + upgrades.spirit + pills.spirit * 2;
  let rawAtkSpeedPct = PLAYER_BASE.atkSpeedPct + upgrades.atkSpeedPct + pills.agility * PILL_EFFECTS.agilityRotationPct;
  let rawCritRate = PLAYER_BASE.critRate + upgrades.critRatePct;
  let rawLifesteal = PLAYER_BASE.lifestealPct + upgrades.lifestealPct;
  let rawOrbDropPct = 0;

  for (const [id, rawCount] of Object.entries(ownedItems)) {
    const count = Math.max(0, rawCount);
    if (count <= 0) continue;
    const def = ITEM_BY_ID[id];
    if (!def) continue;
    const st = def.stats;
    if (st.maxHp) rawMaxHp += st.maxHp * count;
    if (st.armor) rawArmor += st.armor * count;
    if (st.moveSpeedPct) rawMoveSpeedPct += st.moveSpeedPct * count;
    if (st.strength) rawStrength += st.strength * count;
    if (st.spirit) rawSpirit += st.spirit * count;
    if (st.atkSpeedPct) rawAtkSpeedPct += st.atkSpeedPct * count;
    if (st.critRatePct) rawCritRate += st.critRatePct * count;
    if (st.lifestealPct) rawLifesteal += st.lifestealPct * count;
    if (st.orbDropPct) rawOrbDropPct += st.orbDropPct * count;
  }

  const maxHp = Math.max(LIMITS.minPlayerMaxHp, Math.round(rawMaxHp));
  const moveMul = Math.max(0.4, Math.min(1.8, 1 + rawMoveSpeedPct));

  return {
    maxHp,
    armor: rawArmor,
    moveSpeed: Number((PLAYER_BASE.speed * moveMul).toFixed(2)),
    strength: Math.max(0, Math.round(rawStrength)),
    spirit: Math.max(0, Math.round(rawSpirit)),
    atkSpeedPct: Number(rawAtkSpeedPct.toFixed(4)),
    critRate: Math.max(0, Math.min(1, Number(rawCritRate.toFixed(4)))),
    rawLifestealPct: Number(rawLifesteal.toFixed(4)),
    lifestealRate: Math.max(0, Math.min(1, Number(rawLifesteal.toFixed(4)))),
    orbDropMul: Math.max(0.1, Number((1 + rawOrbDropPct + rules.orbDropBonus).toFixed(4))),
    pickupRadius: Math.round(PLAYER_BASE.pickupRadius * rules.pickupRadiusMul),
    enemySpeedMul: rules.enemySpeedMul,
    shieldCap: Math.round(maxHp * LIMITS.shieldMaxHpRatio),
  };
}

export function createLifestealThrottler(): LifestealThrottlerState {
  return { timestampsMs: [] };
}

export function resetLifestealThrottler(state: LifestealThrottlerState): void {
  state.timestampsMs.length = 0;
}

/** 噬灵吸血节流器：非持续命中按概率回 1 血，1 秒滑动窗口内硬上限 10 血 */
export function tryTriggerLifesteal(
  state: LifestealThrottlerState,
  nowMs: number,
  lifestealRate: number,
  rngVal: number,
  hp: number,
  maxHp: number,
  isDot = false,
): { healed: number; nextHp: number } {
  if (isDot || hp >= maxHp || lifestealRate <= 0) {
    return { healed: 0, nextHp: hp };
  }

  let validStart = 0;
  while (
    validStart < state.timestampsMs.length &&
    nowMs - state.timestampsMs[validStart] >= LIMITS.lifestealWindowMs
  ) {
    validStart += 1;
  }
  if (validStart > 0) state.timestampsMs.splice(0, validStart);

  if (state.timestampsMs.length >= LIMITS.maxLifestealPerSec) {
    return { healed: 0, nextHp: hp };
  }

  const chance = Math.max(0, Math.min(1, lifestealRate));
  if (rngVal >= chance) {
    return { healed: 0, nextHp: hp };
  }

  state.timestampsMs.push(nowMs);
  const nextHp = Math.min(maxHp, hp + 1);
  return { healed: nextHp - hp, nextHp };
}
