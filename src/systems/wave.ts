// 波次计时与刷怪调度器（纯函数）

import type { EnemyKind, WaveDef } from '../data/types';

export interface WaveState {
  readonly waveNumber: number;
  readonly durationMs: number;
  elapsedMs: number;
  groupTimers: number[];
  groupSpawned: number[];
}

export function createWaveState(waveDef: WaveDef): WaveState {
  return {
    waveNumber: waveDef.wave,
    durationMs: waveDef.durationMs,
    elapsedMs: 0,
    groupTimers: waveDef.groups.map((g) => g.intervalMs * 0.6),
    groupSpawned: waveDef.groups.map(() => 0),
  };
}

export function isWaveFinished(state: WaveState): boolean {
  return state.elapsedMs >= state.durationMs;
}

export function remainingWaveSeconds(state: WaveState): number {
  return Math.max(0, Math.ceil((state.durationMs - state.elapsedMs) / 1000));
}

/** 推进当前波次并输出本帧应生成的敌人类型列表 */
export function stepWaveSpawns(
  state: WaveState,
  waveDef: WaveDef,
  dtMs: number,
  currentEnemyCount: number,
  maxEnemies: number,
): EnemyKind[] {
  const spawns: EnemyKind[] = [];
  if (dtMs <= 0 || isWaveFinished(state)) return spawns;

  state.elapsedMs = Math.min(state.durationMs, state.elapsedMs + dtMs);
  let room = Math.max(0, maxEnemies - currentEnemyCount);

  for (let i = 0; i < waveDef.groups.length; i++) {
    const group = waveDef.groups[i];
    if (group.startDelayMs && state.elapsedMs < group.startDelayMs) continue;
    if (group.maxTotal !== undefined && state.groupSpawned[i] >= group.maxTotal) continue;

    state.groupTimers[i] += dtMs;
    if (state.groupTimers[i] < group.intervalMs) continue;
    state.groupTimers[i] -= group.intervalMs;

    for (let c = 0; c < group.count; c++) {
      if (room <= 0) break;
      if (group.maxTotal !== undefined && state.groupSpawned[i] >= group.maxTotal) break;
      spawns.push(group.kind);
      state.groupSpawned[i] += 1;
      room -= 1;
    }
  }

  return spawns;
}
