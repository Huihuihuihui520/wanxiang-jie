import { ARTIFACT_MAX_LEVEL, type BehaviorParams } from './types';

/**
 * 插值生成 ARTIFACT_MAX_LEVEL 个等级的法宝参数。
 * 第 n 级（n = 1..ARTIFACT_MAX_LEVEL）的每个数值字段为 first + (last - first) * (n - 1) / (ARTIFACT_MAX_LEVEL - 1)。
 * 默认四舍五入为整数，decimals 中列出的字段保留指定小数位。
 * kind 字段原样保留，first 与 last 的 kind 不同时抛错。
 */
export function buildLevels<T extends BehaviorParams>(
  first: T,
  last: T,
  decimals?: Partial<Record<keyof T, number>>,
): T[] {
  if (first.kind !== last.kind) {
    throw new Error(`kind 不一致: ${first.kind} vs ${last.kind}`);
  }

  const result: T[] = [];
  const keys = Object.keys(first) as Array<keyof T>;

  for (let n = 1; n <= ARTIFACT_MAX_LEVEL; n++) {
    const level = { kind: first.kind } as T;
    for (const key of keys) {
      if (key === 'kind') continue;
      const v1 = first[key];
      const v2 = last[key];
      if (typeof v1 === 'number' && typeof v2 === 'number') {
        const val = n === 1 ? v1 : n === ARTIFACT_MAX_LEVEL ? v2 : v1 + ((v2 - v1) * (n - 1)) / (ARTIFACT_MAX_LEVEL - 1);
        const dec = decimals?.[key];
        if (typeof dec === 'number') {
          const factor = 10 ** dec;
          (level[key] as number) = Math.round((val + Number.EPSILON) * factor) / factor;
        } else {
          (level[key] as number) = Math.round(val);
        }
      } else {
        level[key] = v1;
      }
    }
    result.push(level);
  }

  return result;
}
