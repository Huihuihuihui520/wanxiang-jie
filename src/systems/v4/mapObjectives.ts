// 地图目标（design.md 第 4 节）：灵脉按时间给修为且储量有限；聚灵阵限时提高击杀修为；护宝阵只结算一次
// 灵脉修为不吃击杀加成；同类击杀修为加成不重复相乘

export interface VeinState {
  /** 剩余储量 */
  left: number;
}

/** 玩家在灵脉内时按时间获得修为，耗尽后失效 */
export function tickVein(s: VeinState, inside: boolean, dtMs: number, xpPerSec: number): { state: VeinState; xp: number } {
  if (!inside || s.left <= 0) return { state: s, xp: 0 };
  const xp = Math.min(s.left, (xpPerSec * dtMs) / 1000);
  return { state: { left: s.left - xp }, xp };
}

export interface ArrayState {
  /** 阵法生效截止时间；0 表示未开启 */
  activeUntilMs: number;
}

/** 击杀修为倍率：按击杀时玩家是否在阵内判定，不要求敌人在阵内；多个阵不叠乘 */
export function killXpMultiplier(arrays: readonly ArrayState[], insideFlags: readonly boolean[], nowMs: number, mul: number): number {
  const active = arrays.some((a, i) => insideFlags[i] && nowMs < a.activeUntilMs);
  return active ? mul : 1;
}

export function activateArray(nowMs: number, durationMs: number): ArrayState {
  return { activeUntilMs: nowMs + durationMs };
}

export interface VaultState {
  claimed: boolean;
}

/** 护宝阵：守卫清完后结算一次，返回是否本次发放奖励 */
export function claimVault(s: VaultState, guardsLeft: number): { state: VaultState; reward: boolean } {
  if (s.claimed || guardsLeft > 0) return { state: s, reward: false };
  return { state: { claimed: true }, reward: true };
}

/** 时间表里到期的条目下标（from 为已处理到的下标） */
export function dueObjectives(schedule: readonly { atMs: number }[], from: number, nowMs: number): number[] {
  const due: number[] = [];
  for (let i = from; i < schedule.length && schedule[i].atMs <= nowMs; i++) due.push(i);
  return due;
}
