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

/** 重钧破阵剑：飞行物射程计算（默认 -30%） */
export function calculateChongjunRange(range: number, rangeMul = 0.7): number {
  return Math.round(range * rangeMul);
}

/** 重钧破阵剑：飞行物判定宽度/半径翻倍 */
export function calculateChongjunHitRadius(baseRadius = 10, widthMul = 2): number {
  return baseRadius * widthMul;
}

/** 重钧破阵剑：附加气血伤害计算 */
export function calculateChongjunExtraHpDamage(maxHp: number, hpRatio: number): number {
  return maxHp * hpRatio;
}

/** 重钧破阵剑：判断敌人是否处于身边近距离判定范围内（默认 130 像素） */
export function isChongjunNearEnemy(distSq: number, nearRadius = 130, enemyRadius = 0): boolean {
  const r = nearRadius + enemyRadius;
  return distSq <= r * r;
}

/** 剑罡裂天拳：判断是否为精英或首领目标 */
export function isJiangangTarget(rank: EnemyRank): boolean {
  return rank === 'elite' || rank === 'boss';
}

/** 剑罡裂天拳：累加印记层数（最多 8 层） */
export function addJiangangStack(currentStacks: number, maxStacks = 8): number {
  return Math.min(maxStacks, Math.max(0, currentStacks) + 1);
}

/** 剑罡裂天拳：下一拳对目标的伤害增幅计算 */
export function calculateJiangangBonus(stacks: number, bonusPerStack: number, maxStacks = 8): number {
  return Math.min(maxStacks, Math.max(0, stacks)) * bonusPerStack;
}

/** 腐骨化血掌：判断是否为体修范围功法命中或反震命中 */
export function isFuguPoisonTrigger(
  source: { school?: string; kind?: string; source?: string; fromTrigger?: boolean },
  tags?: readonly string[],
): boolean {
  if (source.source === 'counter') return true;
  if (source.school !== 'body' || source.fromTrigger) return false;
  if (tags && tags.length > 0) return tags.includes('area');
  return (
    source.kind === undefined ||
    source.kind === 'sweep' ||
    source.kind === 'pulse' ||
    source.kind === 'aura' ||
    source.kind === 'zone'
  );
}

/** 腐骨化血掌：回复计算，站在毒液带或周围有染毒敌人时返回回复量，否则为 0 */
export function calculateFuguHeal(healPerSec: number, standingOnTrail: boolean, hasNearbyPoisoned: boolean): number {
  return standingOnTrail || hasNearbyPoisoned ? healPerSec : 0;
}

/** 瘟神不坏体：毒爆伤害计算，基础伤害 + 气血上限 × 8% */
export function calculateWenshenBurstDamage(baseDamage: number, maxHp: number, hpRatio = 0.08): number {
  return baseDamage + Math.floor(maxHp * hpRatio);
}

/** 瘟神不坏体：减伤计算，站在毒修持续区域内返回减伤率，否则为 0 */
export function calculateWenshenDr(damageReductionPct: number, standingInPoisonZone: boolean): number {
  return standingInPoisonZone ? damageReductionPct : 0;
}
