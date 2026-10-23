import type { EvolutionDef } from '../data/evolutions';
import { findEvolution } from './evolution';
import type { Loadout } from './loadout';

/** 与宗门数据独立声明，保持本模块不依赖宗门分支。 */
export interface SectReward { insights: number; focusBonus: number }
export type SectRewardResult = { type: 'evolve'; evo: EvolutionDef }
  | { type: 'insight'; count: number; focusBonus: number };

export function sectReward(
  loadout: Loadout, evolutions: readonly EvolutionDef[], artifactMaxLevel: number, reward: SectReward,
): SectRewardResult {
  const evo = findEvolution(loadout, evolutions, artifactMaxLevel);
  return evo ? { type: 'evolve', evo }
    : { type: 'insight', count: reward.insights, focusBonus: reward.focusBonus };
}
