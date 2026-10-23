import { describe, expect, it } from 'vitest';
import { findNearest, spreadAngles } from '../../src/systems/targeting';

describe('索敌', () => {
  const enemies = [
    { x: 300, y: 0 },
    { x: 100, y: 0 },
    { x: 0, y: 200 },
  ];

  it('返回范围内最近的目标', () => {
    expect(findNearest(0, 0, enemies, 500)).toBe(enemies[1]);
  });

  it('范围内没有目标时返回 null', () => {
    expect(findNearest(0, 0, enemies, 50)).toBeNull();
  });

  it('单把飞剑沿中心方向', () => {
    expect(spreadAngles(1, 1, 0.2)).toEqual([1]);
  });

  it('多把飞剑围绕中心对称散开', () => {
    const a = spreadAngles(0, 3, 0.2);
    expect(a[0]).toBeCloseTo(-0.2);
    expect(a[1]).toBeCloseTo(0);
    expect(a[2]).toBeCloseTo(0.2);
  });
});
