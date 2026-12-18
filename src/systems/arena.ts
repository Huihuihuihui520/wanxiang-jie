// 单屏封闭矩形竞技场边界规则（纯函数）

import { clamp, type Vec2 } from './vec';

export interface ArenaBounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** 将带半径的实体坐标限制在封闭竞技场内部 */
export function clampToArena(x: number, y: number, radius: number, bounds: ArenaBounds): Vec2 {
  return {
    x: clamp(x, bounds.left + radius, bounds.right - radius),
    y: clamp(y, bounds.top + radius, bounds.bottom - radius),
  };
}

/** 判断坐标是否越出竞技场四壁（用于弹道触壁/穿墙检测） */
export function isOutsideArena(x: number, y: number, bounds: ArenaBounds, inset = 0): boolean {
  return x < bounds.left - inset || x > bounds.right + inset || y < bounds.top - inset || y > bounds.bottom + inset;
}
