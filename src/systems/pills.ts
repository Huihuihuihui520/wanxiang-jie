// 自动回血丹（design.md 第 9 节）：伤害结算后仍存活、低于阈值、有药、共享冷却已过才服用，一次最多一颗
// 普通回血丹不能抢在致命伤之前救命，满血不服用

export interface PillParams {
  thresholdPct: number;
  healPct: number;
  cooldownMs: number;
}

export interface PillState {
  left: number;
  readyAtMs: number;
}

export function createPills(count: number): PillState {
  return { left: count, readyAtMs: 0 };
}

/** 一次伤害结算之后调用；hpAfter 为结算后的气血。返回回复量（0 表示不服用）与新状态 */
export function maybeTakePill(
  state: PillState, hpAfter: number, maxHp: number, nowMs: number, p: PillParams,
): { state: PillState; heal: number } {
  const usable = hpAfter > 0 && hpAfter < maxHp && hpAfter < maxHp * p.thresholdPct && state.left > 0 && nowMs >= state.readyAtMs;
  if (!usable) return { state, heal: 0 };
  const heal = Math.min(maxHp - hpAfter, maxHp * p.healPct);
  return { state: { left: state.left - 1, readyAtMs: nowMs + p.cooldownMs }, heal };
}
