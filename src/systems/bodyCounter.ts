import { BRANCH_PARAMS } from '../data/branches';

/** 同一拳仅统计不同生命的敌人；达到阈值后饱和，避免一拳重复申请反震。 */
export function countPunchKnockback(seen: Set<string>, id: number, generation: number): boolean {
  const key = `${id}:${generation}`;
  if (seen.has(key) || seen.size >= BRANCH_PARAMS.body_counter.knockbackCount) return false;
  seen.add(key);
  return seen.size === BRANCH_PARAMS.body_counter.knockbackCount;
}
