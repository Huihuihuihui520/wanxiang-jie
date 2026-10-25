import type Phaser from 'phaser';
import type { AttackParams, PulseParams } from '../../data/types';
import { inCircle } from '../../systems/geometry';
import type { AttackSource, CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import type { AttackBehavior } from './AttackBehavior';
import { poisonAreaEnds } from '../effects/spirits/dewHooks';
import type { AttackExtras } from '../../systems/attackParams';
import { inStamp, stampCorners } from '../../systems/bodySpirits';
import { applyDebuff, rankOf } from '../../systems/debuffs';
import { findNearest } from '../../systems/targeting';
import { beforeAweArea } from '../effects/spirits/aweHooks';
import { pullArea } from './Pull';

const FADE_MS = 250;

export class PulseBehavior implements AttackBehavior {
  private params!: PulseParams;
  private timerMs = 0;
  private stamp?: AttackExtras['stamp'];
  private pull?: AttackExtras['pull'];
  private fadeMs = 0;
  private readonly nearby: Enemy[] = [];
  // 圆环仅分配一次；缩放和透明度由行为更新时间驱动，不累积 tween。
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly def: AttackSource, params: AttackParams, extras?: AttackExtras) {
    this.configure(params, extras);
    this.graphics = scene.add.graphics().setDepth(20).setVisible(false);
  }

  configure(params: AttackParams, extras?: AttackExtras): void {
    if (params.kind !== 'pulse') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
    this.stamp = extras?.stamp;
    this.pull = extras?.pull;
  }

  advance(ms: number): void {
    this.timerMs = Math.max(0, this.timerMs - ms);
  }

  update(dtMs: number, ctx: CombatContext): void {
    this.fadeMs = Math.max(0, this.fadeMs - dtMs);
    const progress = 1 - this.fadeMs / FADE_MS;
    this.graphics.setScale(0.3 + 0.7 * progress).setAlpha(1 - progress).setVisible(this.fadeMs > 0);
    this.timerMs -= dtMs;
    if (this.timerMs > 0) return;
    const p = this.params;
    const { x, y } = ctx.player;
    const stamp = this.stamp;
    const radius = stamp ? Math.hypot(stamp.size, stamp.size / 2) : p.radius;
    const padding = ctx.enemies.active.reduce((max, enemy) => Math.max(max, enemy.radius), 0);
    ctx.enemies.grid.queryRadius(x, y, radius + padding, this.nearby);
    const target = stamp ? findNearest(x, y, this.nearby.filter(e => ctx.enemies.isAlive(e)), radius) : null;
    const angle = target ? Math.atan2(target.y - y, target.x - x) : 0;
    beforeAweArea(ctx, this.def);
    let hits = 0;
    for (const enemy of this.nearby) {
      if (this.def.poisonBurst && hits >= this.def.poisonBurst.maxTargets) break;
      if (this.def.poisonBurst && (enemy.poison.stacks <= 0 || enemy.poison.ms <= 0)) continue;
      if (ctx.enemies.isAlive(enemy) && (stamp ? inStamp(x, y, angle, stamp.size, enemy.x, enemy.y, enemy.radius)
        : inCircle(x, y, radius, enemy.x, enemy.y, enemy.radius))) {
        ctx.hitEnemy(enemy, p.damage, this.def);
        if (stamp && ctx.enemies.isAlive(enemy) && ctx.passGate(enemy.id, `${this.def.id}:stamp`, stamp.intervalMs))
          applyDebuff(enemy.debuffs, { rootMs: stamp.rootMs }, rankOf(enemy.def));
        if (this.pull && ctx.enemies.isAlive(enemy)) pullArea(ctx, this.def, enemy, this.pull);
        hits++;
      }
    }
    this.graphics.clear().setPosition(x, y).setScale(0.3).setAlpha(1).setVisible(true);
    this.graphics.lineStyle(3, this.def.color);
    if (stamp) this.graphics.strokePoints(stampCorners(angle, stamp.size), true);
    else this.graphics.strokeCircle(0, 0, radius);
    this.fadeMs = FADE_MS;
    poisonAreaEnds(ctx, this.def, { x, y }, FADE_MS);
    this.timerMs = p.cooldownMs;
    ctx.events.emit('cast', { source: this.def, x, y, angle: 0 });
  }

  destroy(): void {
    this.graphics.destroy();
    this.nearby.length = 0;
  }
}
