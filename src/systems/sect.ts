import type { SectDef } from '../data/sects';
import { inCircle } from './geometry';
import type { Rng } from './rng';

export type SectPhase = 'dormant' | 'breaching' | 'master' | 'cleared';
export interface SectState {
  id: string;
  x: number;
  y: number;
  phase: SectPhase;
  heldMs: number;
  guardianMs: number;
}
export type SectEvent = { type: 'breachStart' | 'breachDone' | 'spawnMaster' | 'cleared' }
  | { type: 'spawnGuardians'; count: number };
export interface SectStep { state: SectState; events: SectEvent[] }

export function createSectState(def: SectDef, x: number, y: number): SectState {
  return { id: def.id, x, y, phase: 'dormant', heldMs: 0, guardianMs: 0 };
}

export function stepSect(
  state: SectState, def: SectDef, dtMs: number, playerX: number, playerY: number,
): SectStep {
  const inside = inCircle(state.x, state.y, def.breachRadius, playerX, playerY, 0);
  if (state.phase === 'dormant') {
    return inside ? { state: { ...state, phase: 'breaching' }, events: [{ type: 'breachStart' }] }
      : { state, events: [] };
  }
  if (state.phase !== 'breaching') return { state, events: [] };
  const dt = Math.max(0, dtMs);
  const heldMs = Math.min(def.breachHoldMs, state.heldMs + (inside ? dt : 0));
  const timer = state.guardianMs + dt;
  const batches = Math.floor(timer / def.guardianIntervalMs);
  const events: SectEvent[] = [];
  if (batches > 0) events.push({ type: 'spawnGuardians', count: batches * def.guardianBatch });
  const done = heldMs >= def.breachHoldMs;
  if (done) events.push({ type: 'breachDone' }, { type: 'spawnMaster' });
  return {
    state: { ...state, heldMs, guardianMs: timer % def.guardianIntervalMs, phase: done ? 'master' : 'breaching' },
    events,
  };
}

export function onMasterKilled(state: SectState): SectStep {
  return state.phase === 'master'
    ? { state: { ...state, phase: 'cleared' }, events: [{ type: 'cleared' }] }
    : { state, events: [] };
}

export function breachProgress(state: SectState, def: SectDef): number {
  return Math.max(0, Math.min(1, state.heldMs / def.breachHoldMs));
}

export function pickSectSlots<T>(slots: readonly T[], count: number, rng: Rng): T[] {
  const remaining = [...slots];
  const picked: T[] = [];
  while (picked.length < count && remaining.length > 0) {
    const index = Math.floor(rng() * remaining.length);
    picked.push(remaining.splice(index, 1)[0]);
  }
  return picked;
}
