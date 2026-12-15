// v3.0 20 波限时生存调度器：1–19 波倒计时清屏；20 波击杀 Boss（纯函数）

import type { EnemyKind, WaveDef, WaveEnemyWeight } from '../data/types';
import type { Rng } from './rng';

export interface WaveState {
  readonly waveNumber: number;
  readonly durationMs: number;
  elapsedMs: number;
  spawnTimerMs: number;
  eliteTimerMs: number;
  bossSpawned: boolean;
  bossKilled: boolean;
  spawnedTotal: number;
}

export function createWaveState(waveDef: WaveDef): WaveState {
  return {
    waveNumber: waveDef.wave,
    durationMs: waveDef.durationSec * 1000,
    elapsedMs: 0,
    spawnTimerMs: waveDef.isBossWave ? 0 : Math.max(0, waveDef.spawnIntervalMs - 400),
    eliteTimerMs: 0,
    bossSpawned: false,
    bossKilled: false,
    spawnedTotal: 0,
  };
}

export function remainingWaveMs(state: WaveState): number {
  return Math.max(0, state.durationMs - state.elapsedMs);
}

export function isWaveTimedOut(state: WaveState): boolean {
  return state.elapsedMs >= state.durationMs;
}

export function markBossKilled(state: WaveState): void {
  state.bossKilled = true;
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

/** 推进限时波次并输出本帧应生成的敌人列表 */
export function stepWaveSpawns(
  state: WaveState,
  waveDef: WaveDef,
  dtMs: number,
  currentEnemyCount: number,
  maxEnemies: number,
  rng: Rng,
): EnemyKind[] {
  const spawns: EnemyKind[] = [];
  if (dtMs <= 0 || isWaveTimedOut(state)) return spawns;
  if (waveDef.isBossWave && state.bossKilled) return spawns;

  state.elapsedMs = Math.min(state.durationMs, state.elapsedMs + dtMs);
  const cap = Math.min(waveDef.maxConcurrent, maxEnemies);
  let room = Math.max(0, cap - currentEnemyCount);

  if (waveDef.isBossWave && !state.bossSpawned && room > 0) {
    state.bossSpawned = true;
    state.spawnedTotal += 1;
    spawns.push('boss_placeholder');
    room -= 1;
  }

  state.spawnTimerMs += dtMs;
  if (state.spawnTimerMs >= waveDef.spawnIntervalMs) {
    state.spawnTimerMs -= waveDef.spawnIntervalMs;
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

  return spawns;
}
