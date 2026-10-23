import { describe, expect, it } from 'vitest';
import { ELITE_SCHEDULE, SPAWN_CURVE, SPAWN_TABLE } from '../../src/data/enemies';
import { createRng } from '../../src/systems/rng';
import { elitesDue, enemyHpMultiplier, pickSpawn, spawnBatchSize, spawnIntervalMs, spawnPosition } from '../../src/systems/spawn';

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
    expect(enemyHpMultiplier(60_000, SPAWN_CURVE)).toBeCloseTo(1 + SPAWN_CURVE.hpGrowthPerMin + SPAWN_CURVE.hpGrowthQuadPerMin2);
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

describe('精英刷新时间表', () => {
  it('60 秒前不生成，60 秒时生成第一只', () => {
    expect(elitesDue(0, 0, ELITE_SCHEDULE)).toBe(0);
    expect(elitesDue(59_999, 0, ELITE_SCHEDULE)).toBe(0);
    expect(elitesDue(60_000, 0, ELITE_SCHEDULE)).toBe(1);
  });

  it('150 秒时累计两只，之后每隔 90 秒增加一只', () => {
    expect(elitesDue(149_999, 0, ELITE_SCHEDULE)).toBe(1);
    expect(elitesDue(150_000, 0, ELITE_SCHEDULE)).toBe(2);
    expect(elitesDue(240_000, 0, ELITE_SCHEDULE)).toBe(3);
  });

  it('扣除已生成数量，补刷遗漏且不会返回负数', () => {
    expect(elitesDue(150_000, 1, ELITE_SCHEDULE)).toBe(1);
    expect(elitesDue(150_000, 2, ELITE_SCHEDULE)).toBe(0);
    expect(elitesDue(150_000, 3, ELITE_SCHEDULE)).toBe(0);
    expect(elitesDue(600_000, 1, ELITE_SCHEDULE)).toBe(6);
  });

  it('使用传入的时间表，不固定为正式数据中的时刻', () => {
    expect(elitesDue(20, 0, { firstAtMs: 10, intervalMs: 5 })).toBe(3);
  });
});

describe('刷怪表与气血曲线', () => {
  const table = [
    { def: 'a', fromMs: 0, weight: 1 },
    { def: 'b', fromMs: 1000, weight: 3 },
    { def: 'c', fromMs: 5000, weight: 0 },
  ];

  it('只从已解锁的条目中选', () => {
    const rng = createRng(1);
    for (let i = 0; i < 50; i++) expect(pickSpawn(table, 999, rng)).toBe('a');
  });

  it('按权重随机，权重为 0 的条目不会出现', () => {
    const rng = createRng(2);
    const counts: Record<string, number> = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 4000; i++) counts[pickSpawn(table, 10_000, rng)!] += 1;
    expect(counts.c).toBe(0);
    expect(counts.b / counts.a).toBeGreaterThan(2.5);
    expect(counts.b / counts.a).toBeLessThan(3.5);
  });

  it('都未解锁时返回 null', () => {
    expect(pickSpawn([{ def: 'x', fromMs: 1000, weight: 1 }], 0, createRng(3))).toBeNull();
  });

  it('气血倍率含加速项', () => {
    const curve = { ...SPAWN_CURVE, hpGrowthPerMin: 0.2, hpGrowthQuadPerMin2: 0.05 };
    expect(enemyHpMultiplier(0, curve)).toBe(1);
    expect(enemyHpMultiplier(600_000, curve)).toBeCloseTo(8);
  });

  it('正式刷怪表在开局至少有一种敌人可刷', () => {
    expect(pickSpawn(SPAWN_TABLE, 0, createRng(4))).not.toBeNull();
  });
});
