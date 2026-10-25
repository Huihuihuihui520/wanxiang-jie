/** 本命神通纯规则；数值逐项对应 techniques-v4.md 1.5、2.5、3.5。 */
export function missingHpBonus(hp: number, maxHp: number): number {
  const lost = maxHp > 0 ? Math.max(0, 1 - hp / maxHp) : 0;
  return Math.min(6, Math.floor((lost + 1e-9) * 10)) * 0.06;
}

/** 计数触发在冷却期间最多保留一个阈值，无补发债务。 */
export function countedProc(count: number, threshold: number, now: number, ready: number): { count: number; proc: boolean } {
  const next = Math.min(threshold, count + 1);
  return next >= threshold && now >= ready ? { count: 0, proc: true } : { count: next, proc: false };
}

/** 等级相同时按 id 稳定排序；范围以主角到敌人中心的距离判定。 */
export function highestPoisonTargets<T extends { id: number; x: number; y: number; poison: { stacks: number } }>(
  enemies: readonly T[], player: { x: number; y: number }, radius: number, maxTargets: number,
): T[] {
  return enemies.filter(e => Math.hypot(e.x - player.x, e.y - player.y) <= radius)
    .sort((a, b) => b.poison.stacks - a.poison.stacks || a.id - b.id).slice(0, maxTargets);
}

/** 短时表现超额时替换最旧的一条；仅限表现，调用者的伤害结算不进入这个队列。 */
export function boundedBurst<T>(entries: readonly T[], entry: T, capacity: number): T[] {
  if (capacity <= 0) return [];
  const kept = capacity > 1 ? entries.slice(-(capacity - 1)) : [];
  return [...kept, entry];
}

/** 限定来源的易伤与已有通用易伤仍取最大值；输入伤害已经乘过通用易伤。 */
export function scopedVulnerability(damage: number, current: number, bonus: number): number {
  return damage * (1 + Math.max(current, bonus)) / (1 + current);
}
