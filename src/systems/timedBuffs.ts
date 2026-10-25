import type { PlayerStatsV4 } from './stats';

// 限时属性（本命神通“疾风”、金丹分支“反震”元婴强化、“满劲”金刚不坏等）
// 同一 id 再次施加只刷新持续时间与数值；移速按加法叠加，减伤与常驻减伤按乘法合并，总上限沿用 STAT_CAPS

export interface TimedBuff {
  id: string;
  durationMs: number;
  /** 移速提高比例（0.2 表示 +20%） */
  moveSpeedPct?: number;
  /** 减伤（0.1 表示受到的伤害 −10%） */
  damageReductionPct?: number;
}

export interface ActiveBuff extends TimedBuff {
  expiresAtMs: number;
}

export type BuffState = Map<string, ActiveBuff>;

export function createBuffs(): BuffState {
  return new Map();
}

export function addBuff(state: BuffState, buff: TimedBuff, nowMs: number): void {
  state.set(buff.id, { ...buff, expiresAtMs: nowMs + buff.durationMs });
}

/** 移除到期的限时属性；有变化时返回 true */
export function pruneBuffs(state: BuffState, nowMs: number): boolean {
  let changed = false;
  for (const [id, buff] of state) {
    if (nowMs >= buff.expiresAtMs) {
      state.delete(id);
      changed = true;
    }
  }
  return changed;
}

/** 在已计算好的属性上叠加限时属性（不修改输入） */
export function applyBuffs(stats: PlayerStatsV4, state: BuffState, caps: { damageReduction: number }): PlayerStatsV4 {
  if (state.size === 0) return stats;
  let speed = 0;
  let taken = 1 - stats.damageReduction;
  for (const buff of state.values()) {
    speed += buff.moveSpeedPct ?? 0;
    taken *= 1 - (buff.damageReductionPct ?? 0);
  }
  return {
    ...stats,
    moveSpeed: stats.moveSpeed * (1 + speed),
    damageReduction: Math.min(caps.damageReduction, 1 - taken),
  };
}
