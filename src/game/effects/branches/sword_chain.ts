import { rankOf } from '../../../systems/debuffs';
import { soloSwordTarget, swordReturnReady } from '../../../systems/swordBranches';
import { admitVolleyHit } from '../../../systems/swordAux';
import type { CombatContext } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import type { Projectile } from '../../ProjectileManager';
import type { EffectHost, RunEffect } from '../RunEffect';

const enabled = new WeakSet<CombatContext>();
export interface SwordReturn { target: Enemy; generation: number; firstHitAtMs: number; phase?: 'player' | 'enemy' }

export function swordChain(host: EffectHost): RunEffect {
  return {
    id: 'branch:sword_chain',
    sync(ctx) {
      if (ctx.build.main === 'sword' && ctx.build.branch === 'sword_chain' && ctx.nascent) enabled.add(host.combat);
      else enabled.delete(host.combat);
    },
    destroy() { enabled.delete(host.combat); },
  };
}

function valid(p: Projectile, ctx: CombatContext): boolean {
  const state = p.swordReturn;
  return !!state && enabled.has(ctx) && !!p.volley && ctx.enemies.isAlive(state.target)
    && state.target.generation === state.generation
    && soloSwordTarget(ctx.enemies.count, rankOf(state.target.def), p.volley.hits.get(state.target.id) ?? 0);
}

export function beginSwordReturn(p: Projectile, ctx: CombatContext): boolean {
  if (!p.chainReturnMs || !p.swordReturn || p.bouncesLeft <= 0 || !valid(p, ctx)) return false;
  p.swordReturn.phase = 'player';
  p.bouncesLeft--;
  p.damage *= p.bounceMul;
  return true;
}

/** 只复用原弹丸往返；目标换生命、出现其他敌人或共享命中预算耗尽即回收。 */
export function updateSwordReturn(p: Projectile, ctx: CombatContext, dtSec: number, release: (p: Projectile) => void): boolean {
  const state = p.swordReturn;
  if (!state?.phase) return false;
  if (!valid(p, ctx)) { release(p); return true; }
  const destination = state.phase === 'player' ? ctx.player : state.target;
  const dx = destination.x - p.x, dy = destination.y - p.y;
  const dist = Math.hypot(dx, dy), step = Math.hypot(p.vx, p.vy) * Math.max(0, dtSec);
  const arrived = dist <= step + (state.phase === 'enemy' ? state.target.radius + p.hitRadius : 0);
  if (arrived) { p.x = destination.x; p.y = destination.y; }
  else if (dist > 0) { p.x += dx / dist * step; p.y += dy / dist * step; }
  p.sprite.setPosition(p.x, p.y).setRotation(Math.atan2(dy, dx));
  if (arrived && state.phase === 'player') state.phase = 'enemy';
  else if (arrived && swordReturnReady(state.firstHitAtMs, ctx.nowMs)) {
    if (p.volley && admitVolleyHit(p.volley, state.target.id)) ctx.hitEnemy(state.target, p.damage, p.source!);
    release(p);
  }
  return true;
}
