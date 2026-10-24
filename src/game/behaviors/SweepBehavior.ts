import type Phaser from 'phaser';
import type { ArtifactDef, BehaviorParams, SweepParams } from '../../data/artifacts/types';
import { inSector } from '../../systems/geometry';
import { findNearest } from '../../systems/targeting';
import type { CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import type { ArtifactBehavior } from './ArtifactBehavior';

const RETARGET_MS = 100;
const FADE_MS = 200;

export class SweepBehavior implements ArtifactBehavior {
  private params!: SweepParams;
  private timerMs = 0;
  private fadeMs = 0;
  private readonly nearby: Enemy[] = [];
  // 每个行为仅持有一个 Graphics，释放时清空并重画。
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly def: ArtifactDef, params: BehaviorParams) {
    this.configure(params);
    this.graphics = scene.add.graphics().setDepth(20).setVisible(false);
  }

  configure(params: BehaviorParams): void {
    if (params.kind !== 'sweep') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
  }

  advance(ms: number): void {
    this.timerMs = Math.max(0, this.timerMs - ms);
  }

  update(dtMs: number, ctx: CombatContext): void {
    this.fadeMs = Math.max(0, this.fadeMs - dtMs);
    this.graphics.setAlpha(0.35 * this.fadeMs / FADE_MS).setVisible(this.fadeMs > 0);
    this.timerMs -= dtMs;
    if (this.timerMs > 0) return;
    const p = this.params;
    const { x, y } = ctx.player;
    const range = p.range * ctx.stats.areaMul;
    const padding = ctx.enemies.active.reduce((max, enemy) => Math.max(max, enemy.radius), 0);
    ctx.enemies.grid.queryRadius(x, y, range + padding, this.nearby);
    const target = findNearest(x, y, this.nearby.filter((enemy) => ctx.enemies.isAlive(enemy)), range);
    if (!target) {
      this.timerMs = RETARGET_MS;
      return;
    }
    const angle = Math.atan2(target.y - y, target.x - x);
    for (const enemy of this.nearby) {
      if (!ctx.enemies.isAlive(enemy) || !inSector(x, y, angle, p.arcRad, range, enemy.x, enemy.y, enemy.radius)) continue;
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      ctx.hitEnemy(enemy, p.damage, this.def);
      if (ctx.enemies.isAlive(enemy)) {
        ctx.enemies.knockback(enemy, dx || dy ? dx : Math.cos(angle), dx || dy ? dy : Math.sin(angle), p.knockback);
      }
    }
    this.graphics.clear().setPosition(x, y).setAlpha(0.35).setVisible(true);
    this.graphics.fillStyle(this.def.color).beginPath().moveTo(0, 0);
    this.graphics.arc(0, 0, range, angle - p.arcRad / 2, angle + p.arcRad / 2);
    this.graphics.closePath().fillPath();
    this.fadeMs = FADE_MS;
    this.timerMs = p.cooldownMs * ctx.stats.cooldownMul;
  }

  destroy(): void {
    this.graphics.destroy();
    this.nearby.length = 0;
  }
}
