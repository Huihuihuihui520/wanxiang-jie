import { LIMITS } from '../config/limits';
import { BRANCH_PARAMS } from '../data/branches';
import type { EnemyRank } from './debuffs';
import { POISON_V4 } from './poison';

export interface DetonationTarget { id: number; stacks: number; ms: number; dist: number; radius: number }

export function detonationTargets<T extends DetonationTarget>(targets: readonly T[], nascent: boolean): T[] {
  const b = BRANCH_PARAMS.poison_detonate;
  return targets.filter(t => t.ms > 0 && t.stacks >= (nascent ? b.nascentThreshold : b.threshold) && t.dist <= b.range + t.radius)
    .sort((a, z) => z.stacks - a.stacks || a.dist - z.dist || a.id - z.id).slice(0, LIMITS.maxPoisonDetonations);
}

export function detonationCost(stacks: number, rank: EnemyRank, nascent: boolean): number {
  const b = BRANCH_PARAMS.poison_detonate;
  return Math.floor(stacks * (nascent && rank !== 'normal' ? b.nascentEliteRatio : b.consumeRatio));
}

export function poisonOverflow(stacks: number, added: number, ms: number): number {
  return Math.max(0, (ms > 0 ? stacks : 0) + Math.max(0, added) - POISON_V4.maxStacks);
}

export function countPoisonKinds(bits: number, mask: number): number {
  let count = 0;
  for (let rest = bits & mask; rest; rest &= rest - 1) count++;
  return count;
}

/** 消耗满五层的一份余量，单目标只保留不足五层，不积累补发债务。 */
export function overflowRemainder(total: number): number {
  return total % BRANCH_PARAMS.poison_confluence.overflowThreshold;
}
