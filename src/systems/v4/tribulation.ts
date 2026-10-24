import type { Rng } from '../rng';
import type { Vec2 } from '../vec';

// 元婴雷劫与终局时序（design.md 第 6、10 节）
// 玩家在金丹圆满时手动引劫；不能取消；撑过时长即成功；渡劫期间奖励排队到结束后再发

export type TribulationPhase = 'none' | 'ready' | 'active' | 'passed';

export interface TribulationStateV4 {
  phase: TribulationPhase;
  startMs: number;
}

export function createTribulationV4(): TribulationStateV4 {
  return { phase: 'none', startMs: 0 };
}

/** 进入金丹圆满 */
export function markReady(s: TribulationStateV4): TribulationStateV4 {
  return s.phase === 'none' ? { ...s, phase: 'ready' } : s;
}

/** 引劫按钮是否可用：金丹圆满、终局 Boss 尚未出现 */
export function canIgnite(s: TribulationStateV4, bossSpawned: boolean): boolean {
  return s.phase === 'ready' && !bossSpawned;
}

export function ignite(s: TribulationStateV4, nowMs: number, bossSpawned: boolean): TribulationStateV4 {
  if (!canIgnite(s, bossSpawned)) throw new Error('当前不能引劫');
  return { phase: 'active', startMs: nowMs };
}

/** 推进：撑过时长即成功（返回 passed 状态）；失败由死亡结算处理 */
export function updateTribulation(s: TribulationStateV4, nowMs: number, durationMs: number): TribulationStateV4 {
  if (s.phase === 'active' && nowMs - s.startMs >= durationMs) return { ...s, phase: 'passed' };
  return s;
}

/** 渡劫期间获得的奖励（宝箱、护宝阵、换装）排队到雷劫结束后再弹出 */
export function deferRewards(s: TribulationStateV4): boolean {
  return s.phase === 'active';
}

/** 终局 Boss 是否该出现：到达计划时间且不在渡劫中（雷劫已开始则等它结束） */
export function bossDue(nowMs: number, bossAtMs: number, s: TribulationStateV4, alreadySpawned: boolean): boolean {
  return !alreadySpawned && nowMs >= bossAtMs && s.phase !== 'active';
}

export type RunOutcomeV4 = 'cleared' | 'dead' | 'timeout' | null;

/**
 * 同一帧的结算优先级：击败终局 Boss 优先于超时（design.md 第 10 节）。
 * Boss 与主角同帧死亡时也判通关（原文未规定，架构师决定，以玩家完成目标为准）。
 */
export function resolveOutcome(bossKilled: boolean, playerDead: boolean, nowMs: number, timeLimitMs: number): RunOutcomeV4 {
  if (bossKilled) return 'cleared';
  if (playerDead) return 'dead';
  if (nowMs >= timeLimitMs) return 'timeout';
  return null;
}

/** 一波落雷的落点：以玩家当前位置为中心随机偏移；落点锁定后不再追踪 */
export function planStrikes(rng: Rng, player: Readonly<Vec2>, count: number, spread: number): Vec2[] {
  const points: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    // 第一道落在玩家附近，其余在 spread 内随机，制造位置压力
    const dist = i === 0 ? rng() * spread * 0.25 : rng() * spread;
    points.push({ x: player.x + Math.cos(angle) * dist, y: player.y + Math.sin(angle) * dist });
  }
  return points;
}

/** 预警是否足够走出危险区：预警时长内以基础移速能离开半径 */
export function telegraphEscapable(telegraphMs: number, radius: number, moveSpeed: number): boolean {
  return (moveSpeed * telegraphMs) / 1000 > radius;
}
