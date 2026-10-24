import type Phaser from 'phaser';
import type { ArtifactDef, BehaviorParams, QuakeParams } from '../../data/artifacts/types';
import { lifestealAmount, quakeBaseDamage } from '../../systems/evolvedRules';
import { inCircle, inSector } from '../../systems/geometry';
import { findNearest } from '../../systems/targeting';
import type { CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import type { ArtifactBehavior } from './ArtifactBehavior';

const FADE_MS = 250;

export class QuakeBehavior implements ArtifactBehavior {
  private params!: QuakeParams;
  private timerMs = 0;
  private fadeMs = 0;
  private readonly nearby: Enemy[] = [];
  // 扇形与震荡波各一个 Graphics，后续释放清空复用，不累积 tween。
  private readonly sweep: Phaser.GameObjects.Graphics;
  private readonly wave: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly def: ArtifactDef, params: BehaviorParams) {
    this.configure(params);
    this.sweep = scene.add.graphics().setDepth(20).setVisible(false).setName(`${def.id}-sweep`);
    this.wave = scene.add.graphics().setDepth(20).setVisible(false).setName(`${def.id}-wave`);
  }

  configure(params: BehaviorParams): void {
    if (params.kind !== 'quake') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
  }

  advance(ms: number): void {
    this.timerMs = Math.max(0, this.timerMs - ms);
  }

  update(dtMs: number, ctx: CombatContext): void {
    this.fadeMs = Math.max(0, this.fadeMs - dtMs);
    const remaining = this.fadeMs / FADE_MS;
    this.sweep.setAlpha(0.35 * remaining).setVisible(remaining > 0);
    this.wave.setAlpha(remaining).setScale(1 - 0.7 * remaining).setVisible(remaining > 0);
    this.timerMs -= dtMs;
    if (this.timerMs > 0) return;
    const p = this.params;
    const { x, y } = ctx.player;
    const range = p.range * ctx.stats.areaMul;
    const waveRadius = p.waveRadius * ctx.stats.areaMul;
    const searchRange = Math.max(range, waveRadius);
    ctx.enemies.grid.queryRadius(x, y, searchRange + ctx.enemies.maxRadius, this.nearby);
    const target = findNearest(x, y, this.nearby.filter((enemy) => ctx.enemies.isAlive(enemy)), searchRange);
    const angle = target ? Math.atan2(target.y - y, target.x - x) : 0;
    const base = quakeBaseDamage(p.damage, ctx.stats.maxHp, p.maxHpRatio);
    let totalDamage = 0;
    for (const enemy of this.nearby) {
      if (!ctx.enemies.isAlive(enemy)) continue;
      const sector = inSector(x, y, angle, p.arcRad, range, enemy.x, enemy.y, enemy.radius);
      if (!sector && !inCircle(x, y, waveRadius, enemy.x, enemy.y, enemy.radius)) continue;
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      // 扇形与波纹不叠加命中，吸血使用包含暴击、倍率且截去过量的实际伤害。
      totalDamage += ctx.hitEnemy(enemy, base * (sector ? 1 : 0.5), this.def);
      if (ctx.enemies.isAlive(enemy)) {
        ctx.enemies.knockback(enemy, dx || dy ? dx : Math.cos(angle), dx || dy ? dy : Math.sin(angle), p.knockback);
      }
    }
    const heal = lifestealAmount(totalDamage, p.lifestealPct, ctx.stats.maxHp, p.lifestealCapPct);
    if (heal > 0) ctx.healPlayer(heal);
    this.sweep.clear().setPosition(x, y).setAlpha(0.35).setVisible(true);
    this.sweep.fillStyle(this.def.color).beginPath().moveTo(0, 0);
    this.sweep.arc(0, 0, range, angle - p.arcRad / 2, angle + p.arcRad / 2).closePath().fillPath();
    this.wave.clear().setPosition(x, y).setScale(0.3).setAlpha(1).setVisible(true);
    this.wave.lineStyle(4, this.def.color).strokeCircle(0, 0, waveRadius);
    this.fadeMs = FADE_MS;
    this.timerMs = p.cooldownMs * ctx.stats.cooldownMul;
  }

  destroy(): void {
    this.sweep.destroy();
    this.wave.destroy();
    this.nearby.length = 0;
  }
}
