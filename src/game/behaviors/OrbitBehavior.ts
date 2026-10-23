import type Phaser from 'phaser';
import type { ArtifactDef, BehaviorParams, OrbitParams } from '../../data/artifacts/types';
import { inCircle, orbitPositions } from '../../systems/geometry';
import type { CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import { TEX } from '../textures';
import type { ArtifactBehavior } from './ArtifactBehavior';

const HIT_RADIUS = 12;
const CLEANUP_MS = 1000;

export class OrbitBehavior implements ArtifactBehavior {
  private params!: OrbitParams;
  private phase = 0;
  private elapsedMs = 0;
  private cleanupAt = 0;
  // 对象数严格跟随参数数量 + 属性加成；每个环绕物独立记录命中间隔。
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly nextHitAt: Map<number, number>[] = [];
  private readonly nearby: Enemy[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly def: ArtifactDef, params: BehaviorParams) {
    this.configure(params);
  }

  configure(params: BehaviorParams): void {
    if (params.kind !== 'orbit') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
  }

  update(dtMs: number, ctx: CombatContext): void {
    this.elapsedMs += dtMs;
    const p = this.params;
    this.phase = (this.phase + (p.angularSpeed * dtMs) / 1000) % (Math.PI * 2);
    const count = Math.max(0, Math.floor(p.count + ctx.stats.extraProjectiles));
    while (this.images.length > count) {
      this.images.pop()!.destroy();
      this.nextHitAt.pop();
    }
    while (this.images.length < count) {
      this.images.push(this.scene.add.image(0, 0, TEX.sword).setTint(this.def.color).setDepth(20));
      this.nextHitAt.push(new Map());
    }
    if (this.elapsedMs >= this.cleanupAt) {
      for (const hits of this.nextHitAt) {
        for (const [id, time] of hits) if (time <= this.elapsedMs) hits.delete(id);
      }
      this.cleanupAt = this.elapsedMs + CLEANUP_MS;
    }
    const { x, y } = ctx.player;
    const positions = orbitPositions(x, y, count, p.radius * ctx.stats.areaMul, this.phase);
    // 网格只按圆心存储，查询需包含敌人半径，避免漏掉跨格相交的目标。
    const padding = ctx.enemies.active.reduce((max, enemy) => Math.max(max, enemy.radius), 0);
    positions.forEach((point, i) => {
      const angle = this.phase + (i * Math.PI * 2) / count;
      this.images[i].setPosition(point.x, point.y).setRotation(angle + (p.angularSpeed < 0 ? -1 : 1) * Math.PI / 2);
      ctx.enemies.grid.queryRadius(point.x, point.y, HIT_RADIUS + padding, this.nearby);
      const hits = this.nextHitAt[i];
      for (const enemy of this.nearby) {
        if (!ctx.enemies.isAlive(enemy) || (hits.get(enemy.id) ?? 0) > this.elapsedMs) continue;
        if (!inCircle(point.x, point.y, HIT_RADIUS, enemy.x, enemy.y, enemy.radius)) continue;
        ctx.hitEnemy(enemy, p.damage, this.def);
        // 这是单物体命中保护时间，不因冷却缩减而小于 hitIntervalMs。
        hits.set(enemy.id, this.elapsedMs + p.hitIntervalMs);
      }
    });
  }

  destroy(): void {
    for (const image of this.images) image.destroy();
    this.images.length = 0;
    this.nextHitAt.length = 0;
    this.nearby.length = 0;
  }
}
