// 顿悟三选一规则

import type { InsightOption } from '../data/insights';
import type { Rng } from './rng';

export type InsightStacks = Readonly<Record<string, number>>;

/** 抽取最多 count 个互不相同、未升满的选项；全部升满时返回兜底选项 */
export function rollInsightChoices(
  options: readonly InsightOption[],
  stacks: InsightStacks,
  rng: Rng,
  count: number,
  fallback: InsightOption,
): InsightOption[] {
  const pool = options.filter((o) => (stacks[o.id] ?? 0) < o.maxStacks);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = pool.slice(0, count);
  return picked.length > 0 ? picked : [fallback];
}

/** 选中后返回新的层数记录 */
export function applyInsightStack(stacks: InsightStacks, id: string): Record<string, number> {
  return { ...stacks, [id]: (stacks[id] ?? 0) + 1 };
}
