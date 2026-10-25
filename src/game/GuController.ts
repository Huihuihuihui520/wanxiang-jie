import type { GuParams } from '../data/types';
import { rankOf } from '../systems/debuffs';
import { inCircle } from '../systems/geometry';
import { guTarget, guTicks } from '../systems/poisonAux';
import type { CombatContext } from './CombatContext';
import type { Enemy } from './EnemyManager';
import type { Projectile } from './ProjectileManager';

export interface GuState {
  params: GuParams;
  target: Enemy | null;
  generation: number;
  flightMs: number;
  /** null为飞行；0开始为附着期。 */
  ageMs: number | null;
}

/** 蛊虫借用共用投射物池的实体，不另建显示对象；所有伤害仍走Combat。 */
export class GuController {
  private readonly nearby: Enemy[] = [];

  constructor(private readonly projectiles: readonly Projectile[], private readonly release: (p: Projectile) => void,
    private readonly flash: (x: number, y: number, radius: number, color: number) => void) {}

  attached(enemy: Enemy): number {
    return this.projectiles.reduce((n, p) => n + (p.alive && p.gu?.ageMs !== null && p.gu?.target === enemy
      && p.gu.generation === enemy.generation ? 1 : 0), 0);
  }

  update(p: Projectile, dtMs: number, ctx: CombatContext): void {
    const gu = p.gu!;
    if (gu.ageMs === null) { this.fly(p, dtMs, ctx); return; }
    const target = gu.target!;
    if (!ctx.enemies.isAlive(target) || target.generation !== gu.generation) { this.release(p); return; }
    p.x = target.x; p.y = target.y;
    p.sprite.setPosition(p.x + 6, p.y - 6).setRotation(Math.sin(ctx.nowMs / 100) * 0.3);
    const step = guTicks(gu.ageMs, dtMs, gu.params.attachedMs, gu.params.biteIntervalMs);
    gu.ageMs = step.ageMs;
    for (let i = 0; i < step.ticks; i++) {
      if (!ctx.enemies.isAlive(target) || target.generation !== gu.generation) break;
      ctx.hitEnemy(target, p.damage, p.source!);
    }
    if (step.ended) this.explode(p, ctx);
    else if (!ctx.enemies.isAlive(target) || target.generation !== gu.generation) this.release(p);
  }

  private fly(p: Projectile, dtMs: number, ctx: CombatContext): void {
    const gu = p.gu!;
    gu.flightMs += dtMs;
    if (gu.flightMs >= gu.params.flightLifetimeMs) { this.release(p); return; }
    const candidates = ctx.enemies.active.map((enemy) => ({ id: enemy.id, generation: enemy.generation,
      x: enemy.x, y: enemy.y, rank: rankOf(enemy.def), stacks: enemy.poison.stacks, attached: this.attached(enemy) }));
    const chosen = guTarget(candidates, p.x, p.y, p.range, gu.params.maxAttached);
    if (!chosen) return;
    const target = ctx.enemies.active.find((e) => e.id === chosen.id && e.generation === chosen.generation)!;
    const dx = target.x - p.x, dy = target.y - p.y;
    const distance = Math.hypot(dx, dy);
    const speed = Math.hypot(p.vx, p.vy);
    const step = Math.min(distance, speed * dtMs / 1000);
    if (distance > 0) { p.x += dx / distance * step; p.y += dy / distance * step; }
    p.sprite.setPosition(p.x, p.y).setRotation(Math.atan2(dy, dx) + Math.sin(ctx.nowMs / 100) * 0.2);
    if (Math.hypot(target.x - p.x, target.y - p.y) > target.radius + 6) return;
    // 同一帧多只蛊虫按顺序附着，后面的选择会看到更新后的数量。
    if (this.attached(target) >= gu.params.maxAttached) return;
    gu.target = target; gu.generation = target.generation; gu.ageMs = 0;
    p.x = target.x; p.y = target.y;
  }

  private explode(p: Projectile, ctx: CombatContext): void {
    const radius = p.gu!.params.burstRadius;
    const damage = p.gu!.params.burstDamage;
    const source = { ...p.source!, poisonStacks: 0 };
    this.flash(p.x, p.y, radius, p.source!.color);
    ctx.enemies.grid.queryRadius(p.x, p.y, radius + ctx.enemies.maxRadius, this.nearby);
    for (const enemy of this.nearby) {
      if (ctx.enemies.isAlive(enemy) && inCircle(p.x, p.y, radius, enemy.x, enemy.y, enemy.radius)) {
        ctx.hitEnemy(enemy, damage, source);
      }
    }
    this.release(p);
  }
}
