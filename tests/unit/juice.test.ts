import { describe, expect, it } from 'vitest';
import { PLAYER_BASE, SHOP_PARAMS, SKILL_TIER_PRICE } from '../../src/data/shop';
import { SKILLS, STARTER_SKILL_IDS } from '../../src/data/skillsData';
import { ENEMY_DEFS, V3_WAVES } from '../../src/data/wavesData';
import { calcSkillHitDamage } from '../../src/systems/combat';
import {
  addTrauma,
  computeKnockbackVelocity,
  createTraumaState,
  decayVelocity,
  stepTrauma,
} from '../../src/systems/juice';
import { createRng } from '../../src/systems/rng';
import { createSpring, pullSpring, stepSpring } from '../../src/systems/spring';
import { createWaveState, stepWaveSpawns } from '../../src/systems/wave';

describe('手感弹簧、创伤震屏、阻尼击退与首波招式清兵效率', () => {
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

  it('首波招式清兵效率与限时刷怪经济曲线合理', () => {
    const starterSet = new Set<string>(STARTER_SKILL_IDS);
    for (const def of SKILLS.filter((a) => starterSet.has(a.id))) {
      const hitDmg = calcSkillHitDamage(def, 1, PLAYER_BASE.strength, PLAYER_BASE.spirit, PLAYER_BASE.maxHp, 1, 1);
      const dps = (hitDmg * def.projectileCount * 1000) / def.cooldownMs;
      expect(dps * 1.5).toBeGreaterThan(ENEMY_DEFS.grunt.hp);
    }

    const rng = createRng(123);
    const wave1 = V3_WAVES[0];
    const simState = createWaveState(wave1);
    let totalSpawns = 0;
    for (let t = 0; t < wave1.durationSec * 1000; t += 100) {
      totalSpawns += stepWaveSpawns(simState, wave1, 100, 0, wave1.maxConcurrent, rng).length;
    }
    expect(totalSpawns).toBeGreaterThanOrEqual(20);
    const realisticOrbs = Math.floor(totalSpawns * 0.6 * ENEMY_DEFS.grunt.orbDrop * wave1.orbMultiplier) + SHOP_PARAMS.startingOrbs;
    expect(realisticOrbs).toBeGreaterThanOrEqual(SKILL_TIER_PRICE[1]);
  });
});
