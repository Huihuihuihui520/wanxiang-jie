import { LIMITS } from '../config/limits';
import { BRANCH_PARAMS } from '../data/branches';
import type { EnemyRank } from './debuffs';

export interface FullCorpseState { generation: number; since: number | null; readyAt: number }

export function stepFullCorpse(previous: FullCorpseState | undefined, generation: number, full: boolean, rank: EnemyRank, now: number): {
  state: FullCorpseState; burst: boolean;
} {
  const b = BRANCH_PARAMS.poison_corpse;
  const state = previous?.generation === generation ? { ...previous } : { generation, since: null, readyAt: 0 };
  if (!full || rank === 'normal') { state.since = null; return { state, burst: false }; }
  state.since ??= now;
  if (now - state.since < b.fullMs || now < state.readyAt) return { state, burst: false };
  state.since = now; state.readyAt = rank === 'boss' ? now + b.bossIntervalMs : now;
  return { state, burst: true };
}

export function enqueuePoisonCorpse<T>(queue: readonly T[], value: T): T[] {
  return queue.length >= LIMITS.maxCorpseBurstsPerSec ? [...queue] : [...queue, value];
}
