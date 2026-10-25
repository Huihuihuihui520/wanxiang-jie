import type { EnemyRank } from './debuffs';

// 联动功法纯规则函数（docs/techniques-v4.md 第 4 节）
// 不依赖 Phaser，供单元测试与效果系统调用

export interface BiluoDetonateResult {
  consumed: number;
  remaining: number;
  damage: number;
}

/** 碧落凝毒剑：判断敌人毒层是否达到引爆阈值（默认 10 层） */
export function canBiluoDetonate(stacks: number, threshold = 10): boolean {
  return stacks >= threshold;
}

/** 碧落凝毒剑：引爆结算，消耗指定层数（默认 5 层），返回实际消耗层数、剩余层数与触发伤害 */
export function calculateBiluoDetonate(stacks: number, damagePerStack: number, consumeStacks = 5): BiluoDetonateResult {
  const consumed = Math.min(Math.max(0, stacks), consumeStacks);
  const remaining = Math.max(0, stacks - consumed);
  const damage = consumed * damagePerStack;
  return { consumed, remaining, damage };
}

/** 千机蚀骨针：判断敌人毒层是否达到触发阈值（默认 15 层） */
export function isQianjiTrigger(stacks: number, threshold = 15): boolean {
  return stacks >= threshold;
}

export interface QianjiCandidate {
  id: number;
  rank: EnemyRank;
  stacks: number;
  distSq: number;
}

/**
 * 千机蚀骨针：在达到或刷新到 15 层以上的候选敌人中选择目标
 * 优先级：首领 > 精英 > 普通敌人；同等级优先当前触发者，其次优先距离主角最近者
 */
export function selectQianjiTarget<T extends QianjiCandidate>(candidates: readonly T[], triggerId?: number): T | null {
  if (candidates.length === 0) return null;
  const rankWeight = (rank: EnemyRank): number => (rank === 'boss' ? 2 : rank === 'elite' ? 1 : 0);
  return (
    [...candidates].sort((a, b) => {
      const rw = rankWeight(b.rank) - rankWeight(a.rank);
      if (rw !== 0) return rw;
      if (triggerId !== undefined) {
        if (a.id === triggerId && b.id !== triggerId) return -1;
        if (b.id === triggerId && a.id !== triggerId) return 1;
      }
      return a.distSq - b.distSq;
    })[0] ?? null
  );
}
