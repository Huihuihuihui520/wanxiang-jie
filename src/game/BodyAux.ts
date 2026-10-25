import type Phaser from 'phaser';
import type { TechniqueLevel } from '../data/types';
import type { Build, BuildCatalog } from '../systems/build';
import { conditionalRegen, shieldBroken, stepShieldTimer } from '../systems/bodyAux';
import { inCircle } from '../systems/geometry';
import type { CombatContext } from './CombatContext';
import type { Enemy } from './EnemyManager';

interface Host {
  readonly combat: CombatContext;
  readonly shield: number;
  readonly swordAux: { readonly reserved: number };
  readonly hp: number;
  readonly stats: { maxHp: number; regenPerSec: number };
  gainShield(amount: number): void;
}

/** 金钟罩护盾刷新间隔的下限（毫秒） */
export const MIN_SHIELD_INTERVAL_MS = 2000;

/** 体修被动适配：共用全局护盾与回复入口，只保留一个显示对象。 */
export class BodyAux {
  private shield?: TechniqueLevel['timedShield'];
  private regen?: TechniqueLevel['lowHpRegen'];
  private ownRegen = 0;
  private timerMs = 0;
  private armed = false;
  private flashMs = 0;
  /** 金钟罩护盾刷新间隔缩短（本命神通“玄武吐息”）；刷新间隔不低于 MIN_SHIELD_INTERVAL_MS */
  shieldRefreshBonusMs = 0;
  private readonly nearby: Enemy[] = [];
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly host: Host) {
    this.graphics = scene.add.graphics().setDepth(28);
  }

  sync(build: Build, catalog: BuildCatalog): void {
    this.shield = undefined; this.regen = undefined; this.ownRegen = 0;
    for (const owned of build.techniques) {
      const level = catalog.techniques[owned.id]?.levels[owned.level - 1];
      if (level?.timedShield) this.shield = level.timedShield;
      if (level?.lowHpRegen) { this.regen = level.lowHpRegen; this.ownRegen = level.stats?.regenPerSec ?? 0; }
    }
    if (!this.shield) { this.timerMs = 0; this.armed = false; this.flashMs = 0; this.graphics.clear(); }
  }

  regenPerSec(): number {
    const { host } = this;
    return this.regen ? conditionalRegen(host.stats.regenPerSec, this.ownRegen, host.hp,
      host.stats.maxHp, this.regen.threshold, this.regen.multiplier) : host.stats.regenPerSec;
  }

  update(dtMs: number): void {
    const p = this.shield;
    this.graphics.clear();
    if (!p) return;
    const { host } = this;
    const step = stepShieldTimer(this.timerMs, dtMs, Math.max(MIN_SHIELD_INTERVAL_MS, p.intervalMs - this.shieldRefreshBonusMs));
    this.timerMs = step.remainingMs;
    if (step.refresh) {
      const before = host.shield;
      host.gainShield(p.amount);
      if (host.shield > before) this.armed = true;
    }
    const { x, y } = host.combat.player;
    if (this.armed && host.shield > host.swordAux.reserved) {
      this.graphics.lineStyle(3, 0xffb300, 0.8).strokeCircle(x, y, 30);
    }
    this.flashMs = Math.max(0, this.flashMs - dtMs);
    if (this.flashMs > 0) this.graphics.lineStyle(5, 0xfff8e1, this.flashMs / 180).strokeCircle(x, y, p.breakRadius);
  }

  /** 普通护盾池由正变零才破裂；剑罡单独挡接触不算金钟罩破盾。 */
  onShieldDamage(before: number, after: number): void {
    const p = this.shield;
    if (!p || !this.armed || !shieldBroken(before, after)) return;
    this.armed = false;
    this.flashMs = 180;
    const ctx = this.host.combat;
    const { x, y } = ctx.player;
    ctx.enemies.grid.queryRadius(x, y, p.breakRadius + ctx.enemies.maxRadius, this.nearby);
    let hits = 0;
    for (const enemy of this.nearby) {
      if (hits >= p.maxTargets) break;
      if (!ctx.enemies.isAlive(enemy) || !inCircle(x, y, p.breakRadius, enemy.x, enemy.y, enemy.radius)) continue;
      ctx.hitEnemy(enemy, p.breakDamage, { id: 'jinzhong_shield', school: 'body', source: 'counter', fromTrigger: true,
        color: 0xffb300, hpDamagePct: 0, poisonStacks: 0, poisonSource: 0 });
      hits++;
    }
  }

  destroy(): void { this.graphics.destroy(); }
}
