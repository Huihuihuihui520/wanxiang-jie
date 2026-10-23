// 刷怪节奏规则

import type { Rng } from './rng';
import { clamp, type Vec2 } from './vec';

export interface SpawnCurve {
  startIntervalMs: number;
  minIntervalMs: number;
  intervalDecayPerSec: number;
  startBatch: number;
  batchGrowthPerMin: number;
  hpGrowthPerMin: number;
  minSpawnDistance: number;
  maxSpawnDistance: number;
}

export interface EliteSchedule {
  firstAtMs: number;
  intervalMs: number;
}

/** 当前时刻累计应刷出的精英，扣除成功生成的数量；池满时可在下帧补刷。 */
export function elitesDue(elapsedMs: number, spawnedCount: number, schedule: EliteSchedule): number {
  if (elapsedMs < schedule.firstAtMs) return 0;
  const total = 1 + Math.floor((elapsedMs - schedule.firstAtMs) / schedule.intervalMs);
  return Math.max(0, total - spawnedCount);
}

export function spawnIntervalMs(elapsedMs: number, curve: SpawnCurve): number {
  return Math.max(curve.minIntervalMs, curve.startIntervalMs - curve.intervalDecayPerSec * (elapsedMs / 1000));
}

export function spawnBatchSize(elapsedMs: number, curve: SpawnCurve): number {
  return curve.startBatch + Math.floor((elapsedMs / 60000) * curve.batchGrowthPerMin);
}

export function enemyHpMultiplier(elapsedMs: number, curve: SpawnCurve): number {
  return 1 + (elapsedMs / 60000) * curve.hpGrowthPerMin;
}

/** 在主角周围的圆环上随机取刷怪点，并限制在地图边界内 */
export function spawnPosition(
  center: Vec2,
  rng: Rng,
  curve: SpawnCurve,
  worldWidth: number,
  worldHeight: number,
): Vec2 {
  const angle = rng() * Math.PI * 2;
  const dist = curve.minSpawnDistance + rng() * (curve.maxSpawnDistance - curve.minSpawnDistance);
  return {
    x: clamp(center.x + Math.cos(angle) * dist, 0, worldWidth),
    y: clamp(center.y + Math.sin(angle) * dist, 0, worldHeight),
  };
}
