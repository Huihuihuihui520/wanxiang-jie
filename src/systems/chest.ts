import type { EvolutionDef } from '../data/evolutions';
import { findEvolution } from './evolution';
import type { Loadout } from './loadout';

export type ChestReward = { type: 'evolve'; evo: EvolutionDef } | { type: 'insight' };

/** 开箱优先进化；没有满足条件的法宝时获得一次顿悟。 */
export function chestReward(
  loadout: Loadout,
  evolutions: readonly EvolutionDef[],
  artifactMaxLevel: number,
): ChestReward {
  const evo = findEvolution(loadout, evolutions, artifactMaxLevel);
  return evo ? { type: 'evolve', evo } : { type: 'insight' };
}
