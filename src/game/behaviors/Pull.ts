import type { AttackExtras } from '../../systems/attackParams';
import { admitPull, onZoneEdge, pullRequest, type PullBudget } from '../../systems/chainPull';
import { rankOf } from '../../systems/debuffs';
import type { Vec2 } from '../../systems/vec';
import type { AttackSource, CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import type { Zone } from '../ZonePool';

const budgets = new WeakMap<CombatContext, PullBudget>();
function pull(ctx: CombatContext, source: AttackSource, enemy: Enemy, center: Vec2, amount: number): void {
  const dx = center.x - enemy.x, dy = center.y - enemy.y;
  const request = pullRequest(Math.hypot(dx, dy), rankOf(enemy.def), amount);
  if (request <= 0 || !ctx.enemies.isAlive(enemy)) return;
  let budget = budgets.get(ctx); if (!budget) { budget = { at: -1, seen: new Set() }; budgets.set(ctx, budget); }
  if (!admitPull(budget, ctx.nowMs, `${enemy.id}:${enemy.generation}`)) return;
  const movement = { ...source, id: `${source.id}:guiyuan`, fromTrigger: true };
  // 固定吸引距离仍走唯一位移入口；末尾修正只对本次请求生效，不吃“击退距离+30%”。
  const off = ctx.addKnockbackModifier((_enemy, src, distance) => src === movement ? request : distance);
  try { ctx.knockback(enemy, movement, dx, dy, request); } finally { off(); }
}
export function pullArea(ctx: CombatContext, source: AttackSource, enemy: Enemy, rule: NonNullable<AttackExtras['pull']>): void {
  pull(ctx, source, enemy, ctx.player, rule.distance);
}
export function pullZones(ctx: CombatContext, source: AttackSource, zones: readonly Zone[], rule: NonNullable<AttackExtras['pull']>, dtMs: number): void {
  if (dtMs <= 0) return;
  for (const zone of zones) {
    if (!zone.active || zone.expiresAt <= ctx.nowMs) continue;
    const targets = ctx.enemies.active.filter(e => ctx.enemies.isAlive(e) && rankOf(e.def) !== 'boss'
      && onZoneEdge(Math.hypot(e.x - zone.x, e.y - zone.y), zone.radius, e.radius, rule.edgeWidth))
      .sort((a, b) => Math.hypot(a.x - zone.x, a.y - zone.y) - Math.hypot(b.x - zone.x, b.y - zone.y));
    for (const enemy of targets) pull(ctx, source, enemy, zone, rule.zoneSpeed * dtMs / 1000);
  }
}
