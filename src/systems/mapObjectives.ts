// 地图目标（design.md 第 4 节）：灵脉按时间给修为且储量有限；聚灵阵限时提高击杀修为；护宝阵只结算一次
// 灵脉修为不吃击杀加成；同类击杀修为加成不重复相乘
import type { Rng } from './rng';
import type { Vec2 } from './vec';

export interface ObjectiveArea extends Vec2 { radius: number }

/** 在世界内按随机方向生成；靠近边界时向内反射，不缩短距离，也不与已有区域重叠。 */
export function objectivePosition(
  player: Vec2, radius: number, areas: readonly ObjectiveArea[], rng: Rng,
  range: { minDistance: number; maxDistance: number }, world: { width: number; height: number },
): Vec2 | null {
  for (let i = 0; i < 32; i++) {
    const angle = rng() * Math.PI * 2;
    const distance = range.minDistance + rng() * (range.maxDistance - range.minDistance);
    let dx = Math.cos(angle) * distance;
    let dy = Math.sin(angle) * distance;
    if (player.x + dx < radius || player.x + dx > world.width - radius) dx = -dx;
    if (player.y + dy < radius || player.y + dy > world.height - radius) dy = -dy;
    const point = { x: player.x + dx, y: player.y + dy };
    if (point.x < radius || point.x > world.width - radius || point.y < radius || point.y > world.height - radius) continue;
    if (areas.every(a => Math.hypot(a.x - point.x, a.y - point.y) >= a.radius + radius)) return point;
  }
  // 找不到位置时保留时间表条目，下一帧重试。
  return null;
}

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

export interface ObjectiveGuardState extends ArrayState, VaultState { guardsLeft: number }

/** 守阵击杀只按玩家位置计数；已开启阵法不再计数、续时，护宝奖励最多发一次。 */
export function objectiveGuardKill(
  s: ObjectiveGuardState, kind: 'array' | 'vault', inside: boolean, nowMs: number, durationMs: number,
): { state: ObjectiveGuardState; reward: boolean } {
  if (!inside || s.activeUntilMs > 0 || s.claimed) return { state: s, reward: false };
  const guardsLeft = Math.max(0, s.guardsLeft - 1);
  if (kind === 'array') {
    const activeUntilMs = guardsLeft === 0 ? activateArray(nowMs, durationMs).activeUntilMs : 0;
    return { state: { ...s, guardsLeft, activeUntilMs }, reward: false };
  }
  const result = claimVault(s, guardsLeft);
  return { state: { ...s, guardsLeft, claimed: result.state.claimed }, reward: result.reward };
}

/** 时间表里到期的条目下标（from 为已处理到的下标） */
export function dueObjectives(schedule: readonly { atMs: number }[], from: number, nowMs: number): number[] {
  const due: number[] = [];
  for (let i = from; i < schedule.length && schedule[i].atMs <= nowMs; i++) due.push(i);
  return due;
}
