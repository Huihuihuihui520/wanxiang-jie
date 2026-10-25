import type { TechniqueLevel } from '../data/types';
import type { DebuffState, EnemyRank } from './debuffs';
import type { PoisonState } from './poison';

/** 按两个易伤的到期边界分段积分，长帧不会把已到期的易伤算满整帧。 */
export function poisonDamageOverTime(poison: Readonly<PoisonState>, dtMs: number, dpsPerStack: number, debuffs: Readonly<DebuffState>): number {
  const activeMs = Math.max(0, Math.min(dtMs, poison.ms));
  const cuts = [0, Math.min(activeMs, Math.max(0, debuffs.vulnMs)),
    Math.min(activeMs, Math.max(0, debuffs.poisonVulnMs)), activeMs].sort((a, b) => a - b);
  let damage = 0;
  for (let i = 1; i < cuts.length; i++) {
    const start = cuts[i - 1], end = cuts[i];
    damage += (end - start) / 1000 * poison.stacks * dpsPerStack
      * (1 + (start < debuffs.vulnMs ? debuffs.vulnPct : 0))
      * (1 + (start < debuffs.poisonVulnMs ? debuffs.poisonVulnPct : 0));
  }
  return damage;
}

/** 未乘法宝、路线、境界或减益：统一由 Combat 结算一次这些倍率。 */
export function poisonBurstBase(
  poison: Readonly<PoisonState>, dpsPerStack: number, p: NonNullable<TechniqueLevel['poisonBurst']>,
): number {
  if (poison.stacks <= 0 || poison.ms <= 0) return 0;
  return poison.stacks * dpsPerStack * p.multiplier * (poison.stacks >= p.threshold ? p.bonusMul : 1);
}

/** 毒层是整数，按比例传染向下取整；所有实际叠毒仍由 applyPoison 封顶。 */
export function plagueSpreadStacks(stacks: number, ratio: number): number {
  return Math.max(0, Math.floor(stacks * ratio));
}

/** 只允许本功法显式标记的有界尸爆链继续，不让其他触发伤害引发新触发。 */
export function nextPlagueDepth(triggered: boolean, plagueDepth: number | null, maxDepth: number): number | null {
  if (triggered && plagueDepth === null) return null;
  const next = (plagueDepth ?? 0) + 1;
  return next <= maxDepth ? next : null;
}

/** 连续更新时只使用基础属性与计数，不在上一帧结果上叠加，避免属性漂移。 */
export function poisonGuardBonuses(p: NonNullable<TechniqueLevel['poisonGuard']>, count: number): { reduction: number; speedPct: number } {
  const n = Math.max(0, Math.min(p.maxCount, Math.floor(count)));
  return { reduction: n * p.reductionPerEnemy, speedPct: p.maxSpeedPct * n / p.maxCount };
}

export interface GuTarget {
  id: number; generation: number; x: number; y: number; rank: EnemyRank; stacks: number; attached: number;
}

/** 精英与首领优先，在同一优先级中选毒层最高的，再按距离打破平局。 */
export function guTarget(candidates: readonly GuTarget[], x: number, y: number, range: number, maxAttached: number): GuTarget | null {
  let best: GuTarget | null = null, bestDistance = Infinity;
  for (const e of candidates) {
    const distance = Math.hypot(e.x - x, e.y - y);
    if (e.attached >= maxAttached || distance > range) continue;
    const priority = e.rank === 'normal' ? 0 : 1;
    const bestPriority = best?.rank === 'normal' ? 0 : 1;
    if (!best || priority > bestPriority || (priority === bestPriority
      && (e.stacks > best.stacks || (e.stacks === best.stacks && distance < bestDistance)))) {
      best = e; bestDistance = distance;
    }
  }
  return best;
}

/** 三秒附着期内恰好六次噬咬（首跳在0.5秒），长帧也不多补跳。 */
export function guTicks(ageMs: number, dtMs: number, lifetimeMs: number, intervalMs: number): { ageMs: number; ticks: number; ended: boolean } {
  const age = Math.min(lifetimeMs, ageMs + Math.max(0, dtMs));
  return { ageMs: age, ticks: Math.max(0, Math.floor(age / intervalMs) - Math.floor(ageMs / intervalMs)), ended: age >= lifetimeMs };
}
