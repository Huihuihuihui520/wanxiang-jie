// v3.0 20 波限时生存调度器：1–19 波倒计时清屏；20 波击杀 Boss（纯函数）

import type { EnemyKind, WaveDef, WaveEnemyWeight } from '../data/types';
import { clampToArena, type ArenaBounds } from './arena';
import type { Rng } from './rng';

export const SURGE_THRESHOLD_MS = 15_000;
export const SURGE_INTERVAL_MUL = 0.75;
export const SURGE_RING_COUNT = 6;
export const SURGE_RING_RADIUS = 340;

export interface WaveState {
  readonly waveNumber: number;
  readonly durationMs: number;
  elapsedMs: number;
  spawnTimerMs: number;
  eliteTimerMs: number;
  bossSpawned: boolean;
  bossKilled: boolean;
  readonly bossTotalCount: number;
  bossKilledCount: number;
  surgeTriggered: boolean;
  spawnedTotal: number;
}

export interface WaveStepResult {
  readonly spawns: EnemyKind[];
  readonly surgeTriggered: boolean;
  readonly surgeSpawns: EnemyKind[];
}

export function createWaveState(waveDef: WaveDef): WaveState {
  const bossTotalCount = waveDef.isBossWave ? 1 : (waveDef.tribulationBosses?.length ?? 0);
  return {
    waveNumber: waveDef.wave,
    durationMs: waveDef.durationSec * 1000,
    elapsedMs: 0,
    spawnTimerMs: waveDef.isBossWave ? 0 : Math.max(0, waveDef.spawnIntervalMs - 400),
    eliteTimerMs: 0,
    bossSpawned: false,
    bossKilled: false,
    bossTotalCount,
    bossKilledCount: 0,
    surgeTriggered: false,
    spawnedTotal: 0,
  };
}

export function remainingWaveMs(state: WaveState): number {
  return Math.max(0, state.durationMs - state.elapsedMs);
}

export function isWaveSurgeActive(state: WaveState, waveDef: WaveDef): boolean {
  return !waveDef.isBossWave && remainingWaveMs(state) <= SURGE_THRESHOLD_MS;
}

export function getEffectiveSpawnIntervalMs(state: WaveState, waveDef: WaveDef): number {
  return isWaveSurgeActive(state, waveDef) ? waveDef.spawnIntervalMs * SURGE_INTERVAL_MUL : waveDef.spawnIntervalMs;
}

/** 计算妖潮合围环形刷怪坐标并钳制到竞技场内 */
export function computeSurgeRingPositions(
  px: number,
  py: number,
  count: number,
  radius: number,
  bounds: ArenaBounds,
  pad = 28,
  startAngle = 0,
): { x: number; y: number }[] {
  const positions: { x: number; y: number }[] = [];
  if (count <= 0) return positions;
  const step = (Math.PI * 2) / count;
  for (let i = 0; i < count; i++) {
    const ang = startAngle + i * step;
    const rawX = px + Math.cos(ang) * radius;
    const rawY = py + Math.sin(ang) * radius;
    positions.push(clampToArena(rawX, rawY, pad, bounds));
  }
  return positions;
}

export function isWaveTimedOut(state: WaveState): boolean {
  return state.elapsedMs >= state.durationMs;
}

export function markBossKilled(state: WaveState): void {
  state.bossKilledCount += 1;
  if (state.bossTotalCount <= 1 || state.bossKilledCount >= state.bossTotalCount) {
    state.bossKilled = true;
  }
}

export function isWaveFinished(
  state: WaveState,
  waveDef: WaveDef,
): { finished: boolean; victory: boolean } {
  if (waveDef.isBossWave) {
    if (state.bossKilled) return { finished: true, victory: true };
    if (isWaveTimedOut(state)) return { finished: true, victory: false };
    return { finished: false, victory: false };
  }
  if (state.bossTotalCount > 0 && state.bossKilled) return { finished: true, victory: true };
  if (isWaveTimedOut(state)) return { finished: true, victory: true };
  return { finished: false, victory: false };
}

function pickWeightedKind(pool: readonly WaveEnemyWeight[], rng: Rng): EnemyKind {
  let total = 0;
  for (const item of pool) total += item.weight;
  if (total <= 0) return 'grunt';
  let roll = rng() * total;
  for (const item of pool) {
    roll -= item.weight;
    if (roll <= 0) return item.kind;
  }
  return pool[pool.length - 1].kind;
}

/** 推进限时波次并输出常规刷怪与波末妖潮合围事件 */
export function stepWaveSpawnsDetailed(
  state: WaveState,
  waveDef: WaveDef,
  dtMs: number,
  currentEnemyCount: number,
  maxEnemies: number,
  rng: Rng,
): WaveStepResult {
  const spawns: EnemyKind[] = [];
  const surgeSpawns: EnemyKind[] = [];
  let surgeTriggered = false;
  if (dtMs <= 0 || isWaveTimedOut(state)) return { spawns, surgeTriggered, surgeSpawns };
  if (state.bossTotalCount > 0 && state.bossKilled) return { spawns, surgeTriggered, surgeSpawns };

  state.elapsedMs = Math.min(state.durationMs, state.elapsedMs + dtMs);
  const cap = Math.min(waveDef.maxConcurrent, maxEnemies);
  let room = Math.max(0, cap - currentEnemyCount);

  if (state.bossTotalCount > 0 && !state.bossSpawned) {
    const bossList: readonly EnemyKind[] = waveDef.isBossWave ? ['boss_ascension'] : (waveDef.tribulationBosses ?? []);
    if (room >= bossList.length) {
      state.bossSpawned = true;
      for (const bossKind of bossList) {
        spawns.push(bossKind);
        state.spawnedTotal += 1;
        room -= 1;
      }
    }
  }

  if (!waveDef.isBossWave && !state.surgeTriggered && remainingWaveMs(state) <= SURGE_THRESHOLD_MS && !isWaveTimedOut(state)) {
    state.surgeTriggered = true;
    surgeTriggered = true;
    for (let i = 0; i < SURGE_RING_COUNT && room > 0; i++) {
      surgeSpawns.push(pickWeightedKind(waveDef.enemyPool, rng));
      state.spawnedTotal += 1;
      room -= 1;
    }
  }

  const effectiveInterval = getEffectiveSpawnIntervalMs(state, waveDef);
  state.spawnTimerMs += dtMs;
  if (state.spawnTimerMs >= effectiveInterval) {
    state.spawnTimerMs -= effectiveInterval;
    const span = Math.max(0, waveDef.batchMax - waveDef.batchMin);
    const batchCount = waveDef.batchMin + (span > 0 ? Math.floor(rng() * (span + 1)) : 0);
    for (let i = 0; i < batchCount && room > 0; i++) {
      spawns.push(pickWeightedKind(waveDef.enemyPool, rng));
      state.spawnedTotal += 1;
      room -= 1;
    }
  }

  if (waveDef.eliteKind && waveDef.eliteIntervalMs) {
    state.eliteTimerMs += dtMs;
    if (state.eliteTimerMs >= waveDef.eliteIntervalMs && room > 0) {
      state.eliteTimerMs -= waveDef.eliteIntervalMs;
      spawns.push(waveDef.eliteKind);
      state.spawnedTotal += 1;
    }
  }

  return { spawns, surgeTriggered, surgeSpawns };
}

/** 推进限时波次并输出本帧应生成的敌人列表 */
export function stepWaveSpawns(
  state: WaveState,
  waveDef: WaveDef,
  dtMs: number,
  currentEnemyCount: number,
  maxEnemies: number,
  rng: Rng,
): EnemyKind[] {
  const res = stepWaveSpawnsDetailed(state, waveDef, dtMs, currentEnemyCount, maxEnemies, rng);
  return res.surgeSpawns.length > 0 ? [...res.spawns, ...res.surgeSpawns] : res.spawns;
}
