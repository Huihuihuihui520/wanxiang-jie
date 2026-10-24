import type Phaser from 'phaser';
import type { ArtifactDef, BehaviorParams, SwordArrayParams } from '../../data/artifacts/types';
import { findHighestHp, inSwordArray } from '../../systems/evolvedRules';
import type { CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import type { ArtifactBehavior } from './ArtifactBehavior';

const STRIKE_FADE_MS = 200;
const CLEANUP_MS = 1000;
const RETARGET_MS = 100;

export class SwordArrayBehavior implements ArtifactBehavior {
  private params!: SwordArrayParams;
  private phase = 0;
  private elapsedMs = 0;
  private cleanupAt = 0;
  private strikeMs = 0;
  private fadeMs = 0;
  private readonly nearby: Enemy[] = [];
  private readonly nextHitAt = new Map<number, number>();
  // 两个固定 Graphics：一个容纳全部剑光，一个复用斩击，不分配 72 份碰撞体。
  private readonly orbit: Phaser.GameObjects.Graphics;
  private readonly strike: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly def: ArtifactDef, params: BehaviorParams) {
    this.configure(params);
    this.orbit = scene.add.graphics().setDepth(20).setAlpha(0.8).setName(`${def.id}-orbit`);
    this.strike = scene.add.graphics().setDepth(25).setVisible(false).setName(`${def.id}-strike`);
  }

  configure(params: BehaviorParams): void {
    if (params.kind !== 'swordArray') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
  }

  advance(ms: number): void {
    this.strikeMs = Math.max(0, this.strikeMs - ms);
  }

  update(dtMs: number, ctx: CombatContext): void {
    const p = this.params;
    this.elapsedMs += dtMs;
    this.phase = (this.phase + p.angularSpeed * dtMs / 1000) % (Math.PI * 2);
    this.fadeMs = Math.max(0, this.fadeMs - dtMs);
    this.strike.setAlpha(this.fadeMs / STRIKE_FADE_MS).setVisible(this.fadeMs > 0);
    const { x, y } = ctx.player;
    const radius = p.radius * ctx.stats.areaMul;
    const strikeRange = p.strikeRange * ctx.stats.areaMul;
    this.drawOrbit(x, y, radius);
    if (this.elapsedMs >= this.cleanupAt) {
      for (const [id, time] of this.nextHitAt) if (time <= this.elapsedMs) this.nextHitAt.delete(id);
      this.cleanupAt = this.elapsedMs + CLEANUP_MS;
    }
    ctx.enemies.grid.queryRadius(x, y, Math.max(radius + 12, strikeRange) + ctx.enemies.maxRadius, this.nearby);
    for (const enemy of this.nearby) {
      if (!ctx.enemies.isAlive(enemy) || (this.nextHitAt.get(enemy.id) ?? 0) > this.elapsedMs) continue;
      if (!inSwordArray(x, y, radius, enemy.x, enemy.y, enemy.radius)) continue;
      ctx.hitEnemy(enemy, p.orbitDamage, this.def);
      this.nextHitAt.set(enemy.id, this.elapsedMs + p.hitIntervalMs);
    }
    this.strikeMs -= dtMs;
    if (this.strikeMs > 0) return;
    const target = findHighestHp(x, y, this.nearby, strikeRange);
    if (!target || !ctx.enemies.isAlive(target)) {
      this.strikeMs = RETARGET_MS;
      return;
    }
    this.strike.clear().setPosition(target.x, target.y).setAlpha(1).setVisible(true);
    this.strike.lineStyle(5, this.def.color).lineBetween(-35, -35, 35, 35).lineBetween(-20, 30, 20, -30);
    ctx.hitEnemy(target, p.strikeDamage, this.def);
    this.fadeMs = STRIKE_FADE_MS;
    this.strikeMs = p.strikeCooldownMs * ctx.stats.cooldownMul;
  }

  private drawOrbit(x: number, y: number, radius: number): void {
    const p = this.params;
    this.orbit.clear().setPosition(x, y).lineStyle(2, this.def.color);
    for (let i = 0; i < p.orbitCount; i++) {
      const angle = this.phase + i * Math.PI * 2 / p.orbitCount;
      const rx = Math.cos(angle);
      const ry = Math.sin(angle);
      const px = rx * radius;
      const py = ry * radius;
      // 剑光朝切线绘制，只写入同一个 Graphics 的绘制命令，不创建新对象。
      this.orbit.lineBetween(px + ry * 9, py - rx * 9, px - ry * 9, py + rx * 9);
      this.orbit.lineBetween(px - ry * 9, py + rx * 9, px - ry * 4 - rx * 3, py + rx * 4 - ry * 3);
    }
  }

  destroy(): void {
    this.orbit.destroy();
    this.strike.destroy();
    this.nextHitAt.clear();
    this.nearby.length = 0;
  }
}
