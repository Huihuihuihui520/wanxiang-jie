import type { TechniqueLevel } from '../types';

// 功法数据的通用工具

export const DEG = Math.PI / 180;

/** 按层生成 5 层数据，i 为 0~4 */
export function layers(build: (i: number) => TechniqueLevel): TechniqueLevel[] {
  return [0, 1, 2, 3, 4].map(build);
}

/** 从 5 个数里取第 i 层 */
export function at(values: readonly [number, number, number, number, number], i: number): number {
  return values[i];
}
