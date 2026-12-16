import { describe, expect, it } from 'vitest';
import { STAT_UPGRADE_BASE, UPGRADE_RARITY_MULT } from '../../src/data/shop';
import type { StatKey } from '../../src/data/types';
import { createRng } from '../../src/systems/rng';
import { calcStatUpgradeValue, computePlayerStats } from '../../src/systems/stats';
import {
  createUpgradeState,
  formatStatAfterUpgrade,
  formatStatDelta,
  formatStatValue,
  rerollUpgradeChoices,
  rollUpgradeChoices,
  upgradeRefreshCost,
} from '../../src/systems/upgrade';

describe('v3.0 Step 4：波末 8 维淬脉升级 4 选 1 与灵珠刷新', () => {
  it('每次抽取 4 个互不重复主属性，且数值严格匹配基础涨幅 × 稀有度倍率', () => {
    const rng = createRng(2026);
    const intKeys = new Set<StatKey>(['maxHp', 'armor', 'strength', 'spirit']);

    for (const wave of [1, 5, 10]) {
      const choices = rollUpgradeChoices(rng, wave);
      expect(choices).toHaveLength(4);
      expect(new Set(choices.map((c) => c.key)).size).toBe(4);
      for (const c of choices) {
        expect(c.delta).toBe(calcStatUpgradeValue(c.key, c.rarity));
        const raw = STAT_UPGRADE_BASE[c.key] * UPGRADE_RARITY_MULT[c.rarity];
        if (intKeys.has(c.key)) expect(c.delta).toBe(Math.round(raw));
        else expect(c.delta).toBeCloseTo(raw);
      }
    }
  });

  it('刷新费严格遵循 4 + floor(wave * 0.5) + count * 3，灵珠不足时拦截', () => {
    expect(upgradeRefreshCost(0, 1)).toBe(4);
    expect(upgradeRefreshCost(1, 1)).toBe(7);
    expect(upgradeRefreshCost(0, 4)).toBe(6);
    expect(upgradeRefreshCost(2, 4)).toBe(12);

    const rng = createRng(88);
    const state = createUpgradeState(rng, 4);
    const beforeKeys = state.choices.map((c) => c.key);

    const fail = rerollUpgradeChoices(state, 5, rng, 4);
    expect(fail.ok).toBe(false);
    expect(fail.orbs).toBe(5);
    expect(state.refreshCount).toBe(0);
    expect(state.choices.map((c) => c.key)).toEqual(beforeKeys);

    const ok = rerollUpgradeChoices(state, 10, rng, 4);
    expect(ok.ok).toBe(true);
    expect(ok.cost).toBe(6);
    expect(ok.orbs).toBe(4);
    expect(state.refreshCount).toBe(1);
    expect(new Set(state.choices.map((c) => c.key)).size).toBe(4);
  });

  it('属性增量与升级后数值格式化清晰准确', () => {
    const stats = computePlayerStats({});
    expect(formatStatDelta('strength', 6)).toBe('+6');
    expect(formatStatDelta('atkSpeedPct', 0.12)).toBe('+12%');
    expect(formatStatDelta('lifestealPct', 0.045)).toBe('+4.5%');
    expect(formatStatValue('maxHp', stats)).toBe('100');
    expect(formatStatAfterUpgrade('maxHp', 15, stats)).toBe('115');
    expect(formatStatAfterUpgrade('moveSpeedPct', 0.06, stats)).toBe(`${Math.round(225 * 1.06)} px/s`);
    expect(formatStatAfterUpgrade('critRatePct', 0.05, stats)).toBe('10%');
  });
});
