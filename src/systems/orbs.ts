// 灵气珠回收规则

export interface OrbLike {
  x: number;
  y: number;
  alive: boolean;
}

/** 返回离 (px, py) 最远的存活灵气珠下标，没有则返回 -1 */
export function farthestAliveIndex(orbs: readonly OrbLike[], px: number, py: number): number {
  let best = -1;
  let bestDist = -1;
  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    if (!o.alive) continue;
    const dx = o.x - px;
    const dy = o.y - py;
    const d = dx * dx + dy * dy;
    if (d > bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/** 合并后的灵气珠按数值略微放大，便于区分（封顶 2 倍） */
export function orbScale(value: number): number {
  return Math.min(2, 1 + (value - 1) * 0.1);
}
