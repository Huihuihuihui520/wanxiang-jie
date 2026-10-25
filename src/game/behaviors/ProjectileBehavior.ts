import type { AttackParams, MissileParams } from '../../data/types';
import type { AttackExtras } from '../../systems/attackParams';
import { rankOf } from '../../systems/debuffs';
import { findNearest, spreadAngles } from '../../systems/targeting';
import { reverseShotAngle, type VolleyBudget } from '../../systems/swordAux';
import type { AttackSource, CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import type { AttackBehavior } from './AttackBehavior';
import { fireSwordVolley } from '../effects/branches/sword_volley';
import { BRANCH_PARAMS } from '../../data/branches';

/** 没有目标时重新索敌的间隔（毫秒） */
const RETARGET_MS = 100;

/** 优先打精英或首领中气血最高的；没有时打最近的 */
function highestHpElite(x: number, y: number, candidates: readonly Enemy[], range: number): Enemy | null {
  let best: Enemy | null = null;
  for (const e of candidates) {
    if (rankOf(e.def) === 'normal' || (e.x - x) ** 2 + (e.y - y) ** 2 > range * range) continue;
    if (!best || e.hp > best.hp) best = e;
  }
  return best ?? findNearest(x, y, candidates, range);
}

// 投射物行为：冷却结束后朝目标发射 count 个投射物
export class ProjectileBehavior implements AttackBehavior {
  private params!: MissileParams;
  private extras!: AttackExtras;
  private timerMs = 0;
  private readonly nearby: Enemy[] = [];

  constructor(private readonly def: AttackSource, params: AttackParams, extras: AttackExtras) {
    this.configure(params, extras);
  }

  configure(params: AttackParams, extras: AttackExtras): void {
    if (params.kind !== 'projectile') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
    this.extras = extras;
  }

  advance(ms: number): void {
    this.timerMs = Math.max(0, this.timerMs - ms);
  }

  update(dtMs: number, ctx: CombatContext): void {
    this.timerMs -= dtMs;
    if (this.timerMs > 0) return;
    const p = this.params;
    const x = this.extras;
    const { x: px, y: py } = ctx.player;
    ctx.enemies.grid.queryRadius(px, py, p.range, this.nearby);
    const alive = this.nearby.filter((e) => ctx.enemies.isAlive(e));
    const target = p.targeting === 'highestHpElite' ? highestHpElite(px, py, alive, p.range) : findNearest(px, py, alive, p.range);
    const angle = p.gu ? 0 : p.reverseMovement ? reverseShotAngle(ctx.movement, ctx.player, target)
      : target ? Math.atan2(target.y - py, target.x - px) : null;
    if (angle === null) {
      this.timerMs = RETARGET_MS;
      return;
    }
    const volleyLimit = x.swordChainNascent ? BRANCH_PARAMS.sword_chain_return.hitLimit : p.volleyHitLimit;
    const volley: VolleyBudget | undefined = volleyLimit ? { limit: volleyLimit, hits: new Map() } : undefined;
    const spread = p.reverseMovement ? p.spreadRad / Math.max(1, p.count - 1) : p.spreadRad;
    const wall = x.swordVolley && fireSwordVolley(ctx, this.def, p, x, px, py, angle);
    for (const a of wall ? [] : spreadAngles(angle, p.count, spread)) {
      ctx.projectiles.fire(this.def, px, py, {
        angle: a, speed: p.speed, range: p.range, damage: p.damage, pierce: p.pierce, volley,
        wave: p.wave, gu: p.gu, hitRadius: p.hitRadius, scaleY: p.scaleY,
        bounces: x.bounces, bounceDamageMul: x.bounceDamageMul, bounceRange: x.bounceRange, returnDamageMul: x.returnDamageMul,
        flashHoldMs: x.flash?.holdMs,
        chainReturnMs: x.swordChainNascent ? BRANCH_PARAMS.sword_chain_return.intervalMs : undefined,
      });
    }
    this.timerMs = p.cooldownMs;
    ctx.events.emit('cast', { source: this.def, x: px, y: py, angle });
  }

  destroy(): void {}
}
