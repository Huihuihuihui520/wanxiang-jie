import { describe, expect, it } from 'vitest';
import { ENEMY_DEFS } from '../../src/data/wavesData';
import {
  addXp,
  calcWaveUpgradeCount,
  consumeWaveUpgradeCount,
  createXpState,
  getEnemyXp,
  resetWaveXpCounter,
  xpForLevel,
} from '../../src/systems/xp';

describe('v3.1 Step 7：修为经验升级与波末淬脉升级次数', () => {
  it('升级经验公式严格遵循 40 + (lv - 1) * 35', () => {
    expect(xpForLevel(1)).toBe(40);
    expect(xpForLevel(2)).toBe(75);
    expect(xpForLevel(3)).toBe(110);
    expect(xpForLevel(4)).toBe(145);
    expect(xpForLevel(5)).toBe(180);
  });

  it('13 种敌怪修为奖励严格匹配 10 / 22 / 60 / 150', () => {
    expect(getEnemyXp(ENEMY_DEFS.grunt)).toBe(10);
    expect(getEnemyXp(ENEMY_DEFS.rusher)).toBe(10);
    expect(getEnemyXp(ENEMY_DEFS.split_mini)).toBe(10);
    expect(getEnemyXp(ENEMY_DEFS.shooter)).toBe(22);
    expect(getEnemyXp(ENEMY_DEFS.tank)).toBe(22);
    expect(getEnemyXp(ENEMY_DEFS.splitter)).toBe(22);
    expect(getEnemyXp(ENEMY_DEFS.tri_shooter)).toBe(22);
    expect(getEnemyXp(ENEMY_DEFS.bomber)).toBe(22);
    expect(getEnemyXp(ENEMY_DEFS.warden)).toBe(22);
    expect(getEnemyXp(ENEMY_DEFS.charger_elite)).toBe(60);
    expect(getEnemyXp(ENEMY_DEFS.teleporter_elite)).toBe(60);
    expect(getEnemyXp(ENEMY_DEFS.boss_horn_king)).toBe(150);
    expect(getEnemyXp(ENEMY_DEFS.boss_thunder_lord)).toBe(150);
    expect(getEnemyXp(ENEMY_DEFS.boss_twin_yang)).toBe(100);
    expect(getEnemyXp(ENEMY_DEFS.boss_twin_yin)).toBe(100);
    expect(getEnemyXp(ENEMY_DEFS.boss_placeholder)).toBe(150);
    expect(getEnemyXp(ENEMY_DEFS.boss_ascension)).toBe(150);
  });

  it('杀怪修为支持跨多级并保留溢出经验；波末升级保底 1 次、单波上限 3 次', () => {
    const state = createXpState();
    expect(consumeWaveUpgradeCount(state)).toBe(1);

    const noGain = addXp(state, 0);
    expect(noGain).toEqual({ gained: 0, leveledUp: 0, nextLevel: 1 });

    // Lv1->2(40) + Lv2->3(75) = 115，给 125 应升至 Lv3 并留 10 溢出经验
    const res = addXp(state, 125);
    expect(res).toEqual({ gained: 125, leveledUp: 2, nextLevel: 3 });
    expect(state.level).toBe(3);
    expect(state.xp).toBe(10);
    expect(state.waveLevelUps).toBe(2);
    expect(calcWaveUpgradeCount(state.waveLevelUps)).toBe(3);

    // 再升 3 级仍受单波上限 3 次约束，且 consume 后保留等级与溢出经验
    addXp(state, 500);
    expect(state.waveLevelUps).toBeGreaterThanOrEqual(4);
    expect(consumeWaveUpgradeCount(state)).toBe(3);
    expect(state.waveLevelUps).toBe(0);
    expect(state.level).toBeGreaterThanOrEqual(5);
    expect(state.xp).toBeGreaterThan(0);

    addXp(state, 1000);
    resetWaveXpCounter(state);
    expect(state.waveLevelUps).toBe(0);
  });
});
