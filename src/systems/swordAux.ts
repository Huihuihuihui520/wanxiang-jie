import { addShield } from './recovery';
import type { Vec2 } from './vec';

/** 移动时朝背后；静止时使用最近目标方向，没有目标则不出手。 */
export function reverseShotAngle(movement: Readonly<Vec2>, player: Readonly<Vec2>, target: Readonly<Vec2> | null): number | null {
  if (movement.x !== 0 || movement.y !== 0) return Math.atan2(-movement.y, -movement.x);
  return target ? Math.atan2(target.y - player.y, target.x - player.x) : null;
}

/** 齐射共享预算：由该轮全部投射物持有，最后一发回收后释放。 */
export interface VolleyBudget { limit: number; hits: Map<number, number> }
export function admitVolleyHit(budget: VolleyBudget, targetId: number): boolean {
  const used = budget.hits.get(targetId) ?? 0;
  if (used >= budget.limit) return false;
  budget.hits.set(targetId, used + 1);
  return true;
}

export interface DistanceState { distance: number; readyAtMs: number }
/** 按路程累计，长帧只触发一轮，不积累无限补发债务。 */
export function stepDistanceShot(
  state: DistanceState, distance: number, nowMs: number, spacing: number, intervalMs: number,
): { state: DistanceState; fire: boolean } {
  const travelled = state.distance + Math.max(0, distance);
  const fire = travelled >= spacing && nowMs >= state.readyAtMs;
  return { fire, state: {
    distance: fire ? travelled % spacing : Math.min(travelled, spacing),
    readyAtMs: fire ? nowMs + intervalMs : state.readyAtMs,
  } };
}

/** 剑罡只保留完整层；先给其他护盾留空间，再按当前接触伤害折算。 */
export function fitGuard(layers: number, maxLayers: number, contactDamage: number, otherShield: number, maxHp: number): number {
  if (!(contactDamage > 0)) return 0;
  const space = Math.max(0, addShield(0, Infinity, maxHp) - otherShield);
  return Math.max(0, Math.min(layers, maxLayers, Math.floor(space / contactDamage)));
}

/** 剑罡护体的击杀判定：被剑修功法直接命中后这么久内死亡（含毒伤、反震等补刀）都算剑修击杀 */
export const SWORD_KILL_ASSIST_MS = 1000;

export function isSwordKill(nowMs: number, swordHitMs: number): boolean {
  return nowMs - swordHitMs <= SWORD_KILL_ASSIST_MS;
}

export function countSwordKill(kills: number, threshold: number): { kills: number; gained: boolean } {
  const next = kills + 1;
  return { kills: next % threshold, gained: next >= threshold };
}
