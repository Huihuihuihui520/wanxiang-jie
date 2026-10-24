import { ACTIVE_BRANCH_IDS, branchesFor } from '../data/branches';
import type { BranchDef } from '../data/types';
import { isSpecialist, type Build } from './build';
import type { EnemyRank } from './debuffs';

// 金丹分支的运行时规则（docs/techniques-v4.md 1.3、2.3、3.3 节）。参数见 BRANCH_PARAMS

/** 金丹面板给出的分支：主修可选且已接入运行时 */
export function offeredBranches(build: Build): BranchDef[] {
  return branchesFor(build.main, isSpecialist(build)).filter((b) => ACTIVE_BRANCH_IDS.includes(b.id));
}

export interface ExecuteParams {
  executePct: number;
  eliteBonus: number;
  eliteBonusLowHp: number;
  bonusCap: number;
}

/** 斩首：命中后普通敌人气血低于 executePct 时直接处决；精英、首领不能被处决 */
export function shouldExecute(rank: EnemyRank, hpAfter: number, maxHp: number, p: ExecuteParams): boolean {
  return rank === 'normal' && hpAfter > 0 && hpAfter < maxHp * p.executePct;
}

/** 斩首：对精英、首领额外造成本次伤害的一定比例（目标半血以下时更高），单次不超过上限 */
export function executeBonus(rank: EnemyRank, hpBefore: number, maxHp: number, hitDamage: number, p: ExecuteParams): number {
  if (rank === 'normal' || !(hitDamage > 0)) return 0;
  const ratio = hpBefore < maxHp / 2 ? p.eliteBonusLowHp : p.eliteBonus;
  return Math.min(p.bonusCap, hitDamage * ratio);
}

export interface ContagionCandidate {
  id: number;
  stacks: number;
  /** 与传染源的距离 */
  dist: number;
}

/** 传染目标：range 内毒层比传染源少的敌人，按距离由近到远取前 maxTargets 个 */
export function contagionTargets(
  sourceStacks: number, candidates: readonly ContagionCandidate[], range: number, maxTargets: number,
): number[] {
  return candidates
    .filter((c) => c.dist <= range && c.stacks < sourceStacks)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, maxTargets)
    .map((c) => c.id);
}
