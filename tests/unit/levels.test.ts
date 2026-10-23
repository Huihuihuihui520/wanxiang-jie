import { describe, expect, it } from 'vitest';
import { buildLevels } from '../../src/data/artifacts/levels';
import type { OrbitParams, ProjectileParams } from '../../src/data/artifacts/types';

describe('buildLevels 等级插值工具', () => {
  const firstOrbit: OrbitParams = {
    kind: 'orbit',
    damage: 6,
    count: 2,
    radius: 90,
    angularSpeed: 3.0,
    hitIntervalMs: 500,
  };

  const lastOrbit: OrbitParams = {
    kind: 'orbit',
    damage: 16,
    count: 5,
    radius: 120,
    angularSpeed: 4.0,
    hitIntervalMs: 350,
  };

  it('生成 8 个等级，第 1 级等于 first，第 8 级等于 last', () => {
    const levels = buildLevels(firstOrbit, lastOrbit, { angularSpeed: 2 });
    expect(levels).toHaveLength(8);
    expect(levels[0]).toEqual(firstOrbit);
    expect(levels[7]).toEqual(lastOrbit);
  });

  it('中间等级单调递增或递减', () => {
    const levels = buildLevels(firstOrbit, lastOrbit, { angularSpeed: 2 });
    for (let i = 0; i < levels.length - 1; i++) {
      expect(levels[i].damage).toBeLessThanOrEqual(levels[i + 1].damage);
      expect(levels[i].count).toBeLessThanOrEqual(levels[i + 1].count);
      expect(levels[i].radius).toBeLessThanOrEqual(levels[i + 1].radius);
      expect(levels[i].angularSpeed).toBeLessThanOrEqual(levels[i + 1].angularSpeed);
      expect(levels[i].hitIntervalMs).toBeGreaterThanOrEqual(levels[i + 1].hitIntervalMs);
    }
  });

  it('默认整数取整正确', () => {
    const levels = buildLevels(firstOrbit, lastOrbit);
    expect(levels.map((l) => l.damage)).toEqual([6, 7, 9, 10, 12, 13, 15, 16]);
    expect(levels.map((l) => l.count)).toEqual([2, 2, 3, 3, 4, 4, 5, 5]);
    for (const l of levels) {
      expect(Number.isInteger(l.damage)).toBe(true);
      expect(Number.isInteger(l.count)).toBe(true);
      expect(Number.isInteger(l.radius)).toBe(true);
      expect(Number.isInteger(l.hitIntervalMs)).toBe(true);
    }
  });

  it('decimals 指定保留小数位生效', () => {
    const levels = buildLevels(firstOrbit, lastOrbit, { angularSpeed: 2 });
    expect(levels.map((l) => l.angularSpeed)).toEqual([3, 3.14, 3.29, 3.43, 3.57, 3.71, 3.86, 4]);
  });

  it('kind 不一致时抛错', () => {
    const proj: ProjectileParams = {
      kind: 'projectile',
      damage: 10,
      cooldownMs: 800,
      count: 1,
      pierce: 0,
      speed: 800,
      range: 500,
      spreadRad: 0.1,
    };
    expect(() => buildLevels(firstOrbit, proj as unknown as OrbitParams)).toThrow(/kind 不一致/);
  });
});
