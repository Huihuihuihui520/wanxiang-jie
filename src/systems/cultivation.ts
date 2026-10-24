// 局内周天升级规则

export interface CultivationCurve {
  base: number;
  linear: number;
  quadratic: number;
}

export interface CultivationState {
  /** 当前周天，从 1 开始 */
  level: number;
  /** 当前周天内已积累的灵气 */
  xp: number;
}

/** 从第 level 周天升到下一周天所需灵气 */
export function xpToNext(level: number, curve: CultivationCurve): number {
  const n = level - 1;
  return Math.max(1, Math.round(curve.base + curve.linear * n + curve.quadratic * n * n));
}

/** 增加灵气，返回新状态与本次提升的周天数（一次可能连升多级） */
export function addXp(
  state: CultivationState,
  amount: number,
  curve: CultivationCurve,
): { state: CultivationState; gained: number } {
  let level = state.level;
  let xp = state.xp + amount;
  let gained = 0;
  let need = xpToNext(level, curve);
  while (xp >= need) {
    xp -= need;
    level += 1;
    gained += 1;
    need = xpToNext(level, curve);
  }
  return { state: { level, xp }, gained };
}

/** 当前周天进度 0~1，用于进度条 */
export function progressRatio(state: CultivationState, curve: CultivationCurve): number {
  return state.xp / xpToNext(state.level, curve);
}

/** 第 elapsedMs 毫秒掉落灵气珠的价值倍率（分钟按连续值计算） */
export function orbValueMultiplier(elapsedMs: number, perMin: number): number {
  return 1 + perMin * Math.max(0, elapsedMs) / 60_000;
}
