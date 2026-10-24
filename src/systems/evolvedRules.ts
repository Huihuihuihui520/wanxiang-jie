import { distanceSq, type Vec2 } from './vec';

/** 范围内选择当前气血最高的存活目标；同气血时选较近者。 */
export function findHighestHp<T extends Vec2 & { hp: number }>(
  x: number, y: number, candidates: Iterable<T>, range: number,
): T | null {
  let best: T | null = null;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    if (candidate.hp <= 0) continue;
    const distance = distanceSq(x, y, candidate.x, candidate.y);
    if (distance > range * range) continue;
    if (!best || candidate.hp > best.hp || (candidate.hp === best.hp && distance < bestDistance)) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/** 剑阵覆盖剑光所在圆周及其内部（含 12 像素剑光宽度），贴身敌人同样受切割；不逐个遍历显示剑光。 */
export function inSwordArray(
  cx: number, cy: number, radius: number, tx: number, ty: number, targetRadius: number,
): boolean {
  return Math.hypot(tx - cx, ty - cy) <= radius + targetRadius + 12;
}

/** 结算后的有效伤害最多为敌人剩余气血，不能用过量伤害吸血。 */
export function actualHitDamage(hp: number, resolvedDamage: number): number {
  return Math.max(0, Math.min(hp, resolvedDamage));
}

/** 气血上限附加伤害仍需交给 Combat 计算倍率、暴击和状态。 */
export function quakeBaseDamage(damage: number, maxHp: number, maxHpRatio: number): number {
  return damage + maxHp * maxHpRatio;
}

/** 每次挥击的总吸血上限为气血上限的 capPct，整次挥击只结算一次。 */
export function lifestealAmount(totalDamage: number, lifestealPct: number, maxHp: number, capPct: number): number {
  return Math.min(Math.max(0, totalDamage) * Math.max(0, lifestealPct), Math.max(0, maxHp) * capPct);
}
