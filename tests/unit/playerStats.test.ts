import { describe, expect, it } from 'vitest';
import { INSIGHT_OPTIONS } from '../../src/data/insights';
import { computeStats } from '../../src/systems/playerStats';

const base = { maxHp: 100, moveSpeed: 200, pickupRadius: 100 };

describe('主角属性', () => {
  it('无顿悟时为初始属性，竹剑 1 级', () => {
    expect(computeStats(base, {}, INSIGHT_OPTIONS, 8, 0.5)).toEqual({
      maxHp: 100,
      moveSpeed: 200,
      pickupRadius: 100,
      damageMul: 1,
      cooldownMul: 1,
      swordLevel: 1,
    });
  });

  it('属性按层数叠加', () => {
    const s = computeStats(base, { sharp: 2, swift: 1, magnet: 2, vital: 3 }, INSIGHT_OPTIONS, 8, 0.5);
    expect(s.damageMul).toBeCloseTo(1.24);
    expect(s.moveSpeed).toBeCloseTo(216);
    expect(s.pickupRadius).toBeCloseTo(150);
    expect(s.maxHp).toBe(160);
  });

  it('竹剑等级不超过 8 级', () => {
    expect(computeStats(base, { sword_up: 20 }, INSIGHT_OPTIONS, 8, 0.5).swordLevel).toBe(8);
  });

  it('冷却缩短有上限', () => {
    expect(computeStats(base, { haste: 100 }, INSIGHT_OPTIONS, 8, 0.5).cooldownMul).toBeCloseTo(0.5);
  });
});
