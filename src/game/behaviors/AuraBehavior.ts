import type Phaser from 'phaser';
import type { AttackParams, AuraParams } from '../../data/types';
import { inCircle } from '../../systems/geometry';
import { auraDebuff } from '../../systems/bodyAux';
import { applyDebuff, rankOf } from '../../systems/debuffs';
import type { AttackSource, CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import type { AttackBehavior } from './AttackBehavior';

const MAX_TARGETS = 30;

// 光环：跟随主角的圆形范围，定时对范围内敌人结算（每次最多 30 个目标）
export class AuraBehavior implements AttackBehavior {
  private params!: AuraParams;
  private timerMs = 0;
  private readonly nearby: Enemy[] = [];
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly def: AttackSource, params: AttackParams) {
    this.graphics = scene.add.graphics().setDepth(6);
    this.configure(params);
  }

  configure(params: AttackParams): void {
    if (params.kind !== 'aura') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
    this.graphics.clear().fillStyle(this.def.color, 0.15).fillCircle(0, 0, params.radius)
      .lineStyle(2, this.def.color, 0.5).strokeCircle(0, 0, params.radius);
  }

  update(dtMs: number, ctx: CombatContext): void {
    const p = this.params;
    const { x, y } = ctx.player;
    this.graphics.setPosition(x, y);
    this.timerMs -= dtMs;
    if (this.timerMs > 0) return;
    this.timerMs = p.tickMs;
    ctx.enemies.grid.queryRadius(x, y, p.radius + ctx.enemies.maxRadius, this.nearby);
    let hits = 0;
    for (const enemy of this.nearby) {
      if (hits >= (p.maxTargets ?? MAX_TARGETS)) break;
      if (!ctx.enemies.isAlive(enemy) || !inCircle(x, y, p.radius, enemy.x, enemy.y, enemy.radius)) continue;
      if (p.damage === 0 && this.def.debuff) {
        const rank = rankOf(enemy.def);
        applyDebuff(enemy.debuffs, auraDebuff(this.def.debuff, rank, p.bossSlowMul ?? 1), rank);
      } else ctx.hitEnemy(enemy, p.damage, this.def);
      hits += 1;
    }
  }

  destroy(): void {
    this.graphics.destroy();
    this.nearby.length = 0;
  }
}
