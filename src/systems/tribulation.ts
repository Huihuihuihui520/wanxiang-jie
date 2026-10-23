import type { Rng } from './rng';

/** 持续区间为 [开始时刻, 结束时刻)，剩余时间始终为正数。 */
export function tribulationAt(
  elapsedMs: number, startsAtMs: readonly number[], durationMs: number,
): { index: number; remainingMs: number } | null {
  for (let index = 0; index < startsAtMs.length; index++) {
    const remainingMs = startsAtMs[index] + durationMs - elapsedMs;
    if (elapsedMs >= startsAtMs[index] && remainingMs > 0) return { index, remainingMs };
  }
  return null;
}

/** 第 k 次心魔劫每轮的落雷数量。 */
export function strikesForWave(index: number, lightning: { baseStrikes: number; extraStrikesPerWave: number }): number {
  return lightning.baseStrikes + index * lightning.extraStrikesPerWave;
}

/** 从未获得的词条中不放回抽取最多三项，所有随机数由调用方提供。 */
export function rollBlessings<T extends { id: string }>(
  all: readonly T[], owned: readonly string[], rng: Rng, count: number,
): T[] {
  const pool = [...new Map(all.filter((item) => !owned.includes(item.id)).map((item) => [item.id, item])).values()];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.max(0, Math.min(3, count)));
}
