import type Phaser from 'phaser';
import type { AttackParams, SweepParams } from '../../data/types';
import { attackBase } from '../../systems/damage';
import { applyDebuff, rankOf } from '../../systems/debuffs';
import { inCircle, inSector } from '../../systems/geometry';
import { findNearest } from '../../systems/targeting';
import type { AttackExtras } from '../../systems/attackParams';
import type { AttackSource, CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import type { AttackBehavior } from './AttackBehavior';

const RETARGET_MS = 100;
const DOUBLE_SWING_RAD = Math.PI / 4;
const BOSS_KNOCKBACK_SLOW = { slowPct: 0.2, slowMs: 500 } as const;
const FADE_MS = 200;

export class SweepBehavior implements AttackBehavior {
  private params!: SweepParams;
  private extras!: AttackExtras;
  private timerMs = 0;
  private fadeMs = 0;
  private readonly nearby: Enemy[] = [];
  private readonly contacts: Enemy[] = [];
  private readonly struck = new Set<number>();
  private readonly bumped = new Set<number>();
  /** 碰撞伤害的来源：触发伤害，不吃气血系数、不再触发其他效果 */
  private collision!: AttackSource;
  // 每个行为仅持有一个 Graphics，释放时清空并重画。
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly def: AttackSource, params: AttackParams, extras: AttackExtras) {
    this.configure(params, extras);
    this.graphics = scene.add.graphics().setDepth(20).setVisible(false);
  }

  configure(params: AttackParams, extras: AttackExtras): void {
    if (params.kind !== 'sweep') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
    this.extras = extras;
    this.collision = { ...this.def, id: `${this.def.id}:collide`, fromTrigger: true, poisonStacks: 0, debuff: undefined };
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
    const range = p.range;
    const padding = ctx.enemies.active.reduce((max, enemy) => Math.max(max, enemy.radius), 0);
    ctx.enemies.grid.queryRadius(x, y, range + padding, this.nearby);
    const target = findNearest(x, y, this.nearby.filter((enemy) => ctx.enemies.isAlive(enemy)), range);
    if (!target) {
      this.timerMs = RETARGET_MS;
      return;
    }
    const base = Math.atan2(target.y - y, target.x - x);
    // 分光：左右各挥一次（夹角 45°）；同一敌人每次出手只吃一刀
    const angles = this.extras.doubleSwing ? [base - DOUBLE_SWING_RAD / 2, base + DOUBLE_SWING_RAD / 2] : [base];
    this.struck.clear();
    this.bumped.clear();
    for (const angle of angles) {
      for (const enemy of this.nearby) {
        if (this.struck.has(enemy.id) || !ctx.enemies.isAlive(enemy)) continue;
        if (!inSector(x, y, angle, p.arcRad, range, enemy.x, enemy.y, enemy.radius)) continue;
        this.struck.add(enemy.id);
        const dx = enemy.x - x || Math.cos(angle);
        const dy = enemy.y - y || Math.sin(angle);
        ctx.hitEnemy(enemy, p.damage, this.def);
        if (!ctx.enemies.isAlive(enemy) || p.knockback <= 0) continue;
        if (rankOf(enemy.def) === 'boss') {
          // 首领不吃击退，改为短暂减速
          applyDebuff(enemy.debuffs, BOSS_KNOCKBACK_SLOW, 'boss');
        } else if (ctx.enemies.push(enemy, dx, dy, p.knockback) > 0 && p.collide) {
          // 碰撞伤害按拳罡的完整伤害（含气血系数）折算
          const full = attackBase(p.damage, this.def.school, this.def.hpDamagePct, ctx.stats);
          this.collide(enemy, full * p.collide.damageMul, p.collide.radius, ctx);
        }
      }
    }
    this.graphics.clear().setPosition(x, y).setAlpha(0.35).setVisible(true);
    for (const angle of angles) {
      this.graphics.fillStyle(this.def.color).beginPath().moveTo(0, 0);
      this.graphics.arc(0, 0, range, angle - p.arcRad / 2, angle + p.arcRad / 2);
      this.graphics.closePath().fillPath();
    }
    this.fadeMs = FADE_MS;
    this.timerMs = p.cooldownMs;
  }

  /** 被击退的敌人撞到附近的敌人：对后者造成碰撞伤害（触发），每个敌人每次出手最多吃一次，不连锁 */
  private collide(mover: Enemy, damage: number, radius: number, ctx: CombatContext): void {
    ctx.enemies.grid.queryRadius(mover.x, mover.y, radius + mover.radius + ctx.enemies.maxRadius, this.contacts);
    for (const other of this.contacts) {
      if (other === mover || this.bumped.has(other.id) || !ctx.enemies.isAlive(other)) continue;
      if (!inCircle(mover.x, mover.y, radius + mover.radius, other.x, other.y, other.radius)) continue;
      this.bumped.add(other.id);
      ctx.hitEnemy(other, damage, this.collision);
    }
  }

  destroy(): void {
    this.graphics.destroy();
    this.nearby.length = 0;
  }
}
