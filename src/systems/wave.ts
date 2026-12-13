// 固定刷怪总数波次调度器：刷满本波总数且清场全部敌怪才过波（纯函数）

import type { EnemyKind, WaveDef } from '../data/types';

export interface WaveState {
  readonly waveNumber: number;
  readonly totalEnemies: number;
  spawnedTotal: number;
  elapsedMs: number;
  groupTimers: number[];
  groupSpawned: number[];
}

export function createWaveState(waveDef: WaveDef): WaveState {
  const totalEnemies = waveDef.groups.reduce((sum, g) => sum + g.total, 0);
  return {
    waveNumber: waveDef.wave,
    totalEnemies,
    spawnedTotal: 0,
    elapsedMs: 0,
    groupTimers: waveDef.groups.map((g) => g.intervalMs * 0.7),
    groupSpawned: waveDef.groups.map(() => 0),
  };
}

/** 是否已将本波固定配额的敌怪全部刷出 */
export function isAllSpawned(state: WaveState): boolean {
  return state.spawnedTotal >= state.totalEnemies;
}

/** 固定配额全部刷出且场上存活敌怪数为 0 时结束本波 */
export function isWaveFinished(state: WaveState, activeEnemyCount = 0): boolean {
  return state.spawnedTotal >= state.totalEnemies && activeEnemyCount <= 0;
}

/** 当前波次剩余待击杀数量（未刷出 + 场上存活） */
export function remainingWaveEnemies(state: WaveState, activeEnemyCount: number): number {
  return Math.max(0, state.totalEnemies - state.spawnedTotal) + Math.max(0, activeEnemyCount);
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
  if (dtMs <= 0 || isAllSpawned(state)) return spawns;

  state.elapsedMs += dtMs;
  let room = Math.max(0, maxEnemies - currentEnemyCount);

  for (let i = 0; i < waveDef.groups.length; i++) {
    const group = waveDef.groups[i];
    if (group.startDelayMs && state.elapsedMs < group.startDelayMs) continue;
    if (state.groupSpawned[i] >= group.total) continue;

    state.groupTimers[i] += dtMs;
    if (state.groupTimers[i] < group.intervalMs) continue;
    state.groupTimers[i] -= group.intervalMs;

    for (let c = 0; c < group.count; c++) {
      if (room <= 0 || state.groupSpawned[i] >= group.total) break;
      spawns.push(group.kind);
      state.groupSpawned[i] += 1;
      state.spawnedTotal += 1;
      room -= 1;
    }
  }

  return spawns;
}
