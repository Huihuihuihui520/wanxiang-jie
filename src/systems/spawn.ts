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
