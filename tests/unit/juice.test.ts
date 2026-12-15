import { describe, expect, it } from 'vitest';
import { ARTIFACTS, STARTER_GONGFA_IDS } from '../../src/data/artifacts';
import { PLAYER_BASE, SHOP_PARAMS, SKILL_TIER_PRICE } from '../../src/data/shop';
import { ENEMY_DEFS, MVP_WAVES } from '../../src/data/waves';
import {
  addTrauma,
  computeKnockbackVelocity,
  createTraumaState,
  decayVelocity,
  stepTrauma,
} from '../../src/systems/juice';
import { createSpring, pullSpring, stepSpring } from '../../src/systems/spring';
import { createWaveState, stepWaveSpawns } from '../../src/systems/wave';

describe('手感弹簧、创伤震屏与阻尼击退', () => {
  it('弹簧受拉产生过冲并收敛回目标值', () => {
    const s = createSpring(1, 220, 14);
    pullSpring(s, 0.5);
    expect(s.x).toBeCloseTo(1.5);
    let minSeen = s.x;
    for (let i = 0; i < 60; i++) {
      const val = stepSpring(s, 1 / 60);
      minSeen = Math.min(minSeen, val);
    }
    expect(minSeen).toBeLessThan(1);
    expect(Math.abs(s.x - 1)).toBeLessThan(0.05);
  });

  it('创伤值封顶 1，并在 1/decay 秒内归零复位', () => {
    const t = createTraumaState(2.5, 10, 8);
    addTrauma(t, 0.7);
    addTrauma(t, 0.8);
    expect(t.trauma).toBe(1);

    const offset = stepTrauma(t, 0.05);
    expect(Math.abs(offset.x)).toBeLessThanOrEqual(10);
    expect(Math.abs(offset.y)).toBeLessThanOrEqual(8);

    const settled = stepTrauma(t, 0.45);
    expect(t.trauma).toBe(0);
    expect(settled).toEqual({ x: 0, y: 0 });
  });

  it('击退速度按受击反方向发射并随阻尼衰减归零', () => {
    const v = computeKnockbackVelocity(100, 100, 60, 100, 300);
    expect(v.x).toBeCloseTo(300);
    expect(v.y).toBeCloseTo(0);

    let vx = v.x;
    let vy = v.y;
    for (let i = 0; i < 60; i++) {
      const next = decayVelocity(vx, vy, 10, 1 / 60);
      vx = next.x;
      vy = next.y;
    }
    expect(vx).toBe(0);
    expect(vy).toBe(0);
  });

  it('经济上下限与首波清兵效率：满杀买不满3件1阶，60%击杀稳买1阶功法，6本初始功法两拍内带走妖卒', () => {
    const starterSet = new Set<string>(STARTER_GONGFA_IDS);
    for (const def of ARTIFACTS.filter((a) => starterSet.has(a.id))) {
      const castDmg = PLAYER_BASE.spiritPower * def.baseDamageRatio * Math.max(1, def.baseProjectileCount);
      expect(castDmg * 2).toBeGreaterThan(ENEMY_DEFS.grunt.hp);
    }

    const wave1 = MVP_WAVES[0];
    const simState = createWaveState(wave1);
    let totalSpawns = 0;
    for (let t = 0; t < 60_000; t += 100) {
      totalSpawns += stepWaveSpawns(simState, wave1, 100, 0, 200).length;
    }
    expect(totalSpawns).toBe(simState.totalEnemies);
    const maxWave1Orbs = Math.round(totalSpawns * ENEMY_DEFS.grunt.orbDrop * wave1.orbMultiplier) + SHOP_PARAMS.startingOrbs;
    const realisticOrbs = Math.floor(totalSpawns * 0.6 * ENEMY_DEFS.grunt.orbDrop * wave1.orbMultiplier) + SHOP_PARAMS.startingOrbs;

    expect(maxWave1Orbs).toBeLessThan(SKILL_TIER_PRICE[1] * 3);
    expect(realisticOrbs).toBeGreaterThanOrEqual(SKILL_TIER_PRICE[1]);
  });
});
