import { describe, expect, it } from 'vitest';
import { SPAWN_CURVE } from '../../src/data/enemies';
import { createRng } from '../../src/systems/rng';
import { enemyHpMultiplier, spawnBatchSize, spawnIntervalMs, spawnPosition } from '../../src/systems/spawn';

describe('刷怪节奏', () => {
  it('刷怪间隔随时间缩短，但不低于下限', () => {
    expect(spawnIntervalMs(0, SPAWN_CURVE)).toBe(SPAWN_CURVE.startIntervalMs);
    expect(spawnIntervalMs(60_000, SPAWN_CURVE)).toBeLessThan(SPAWN_CURVE.startIntervalMs);
    expect(spawnIntervalMs(3_600_000, SPAWN_CURVE)).toBe(SPAWN_CURVE.minIntervalMs);
  });

  it('每批数量与怪物气血随时间增长', () => {
    expect(spawnBatchSize(0, SPAWN_CURVE)).toBe(SPAWN_CURVE.startBatch);
    expect(spawnBatchSize(120_000, SPAWN_CURVE)).toBeGreaterThan(SPAWN_CURVE.startBatch);
    expect(enemyHpMultiplier(0, SPAWN_CURVE)).toBe(1);
    expect(enemyHpMultiplier(60_000, SPAWN_CURVE)).toBeCloseTo(1 + SPAWN_CURVE.hpGrowthPerMin);
  });

  it('刷怪点在主角周围圆环上', () => {
    const rng = createRng(5);
    const center = { x: 3000, y: 5000 };
    for (let i = 0; i < 100; i++) {
      const p = spawnPosition(center, rng, SPAWN_CURVE, 10_000, 10_000);
      const d = Math.hypot(p.x - center.x, p.y - center.y);
      expect(d).toBeGreaterThanOrEqual(SPAWN_CURVE.minSpawnDistance - 1e-6);
      expect(d).toBeLessThanOrEqual(SPAWN_CURVE.maxSpawnDistance + 1e-6);
    }
  });

  it('刷怪点不超出地图边界', () => {
    const rng = createRng(6);
    for (let i = 0; i < 100; i++) {
      const p = spawnPosition({ x: 0, y: 0 }, rng, SPAWN_CURVE, 2000, 2000);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(2000);
      expect(p.y).toBeLessThanOrEqual(2000);
    }
  });
});
