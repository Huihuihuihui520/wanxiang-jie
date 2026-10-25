import type Phaser from 'phaser';
import { LIMITS } from '../config/limits';
import { POISON_SOURCE_INDEX } from '../data/techniques';
import type { TechniqueLevel } from '../data/types';
import { inCircle } from '../systems/geometry';
import { nextPlagueDepth, plagueSpreadStacks } from '../systems/poisonAux';
import { applyPoison, POISON_V4 } from '../systems/poison';
import { consumeBudget } from '../systems/rateLimit';
import type { CombatContext } from './CombatContext';
import type { Enemy } from './EnemyManager';
import { zonePoolOf, type Zone, type ZonePool } from './ZonePool';

type Plague = NonNullable<TechniqueLevel['plague']>;
interface Corpse { x: number; y: number; stacks: number; depth: number; params: Plague; waterStacks: number }
interface Water { zone: Zone; depth: number; stacks: number; tickMs: number }
interface Flash { x: number; y: number; radius: number; expiresAt: number }

/** 尸爆延后到update处理，死亡回调只保存数值快照，不递归派发尸爆或持有敌人引用。 */
export class CorpsePlague {
  private params?: Plague;
  private waterStacks = 0;
  private readonly queue: Corpse[] = [];
  private readonly waters: Water[] = [];
  private readonly flashes: Flash[] = [];
  private readonly nearby: Enemy[] = [];
  private readonly pool: ZonePool;
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly ctx: CombatContext) {
    this.pool = zonePoolOf(scene);
    this.graphics = scene.add.graphics().setDepth(21);
  }

  sync(level: TechniqueLevel | undefined): void {
    this.params = level?.plague;
    this.waterStacks = level?.poison?.stacks ?? 0;
    if (!this.params) this.clear();
  }

  onKill(enemy: Enemy): void {
    const p = this.params, poison = enemy.deathPoison;
    if (!p || poison.stacks <= 0 || poison.ms <= 0) return;
    const depth = nextPlagueDepth(enemy.deathTriggered, enemy.plagueDepth, LIMITS.maxChainDepth);
    if (depth === null || this.queue.length >= LIMITS.maxCorpseBurstsPerSec) return;
    const budget = this.ctx.poisonBudgets.corpse;
    if (budget.used >= LIMITS.maxCorpseBurstsPerSec && this.ctx.nowMs - budget.windowStartMs < 1000) return;
    this.queue.push({ x: enemy.x, y: enemy.y, stacks: poison.stacks, depth, params: p, waterStacks: this.waterStacks });
  }

  update(): void {
    while (this.queue.length > 0) {
      // 在实际爆炸时扣预算，跨窗口的待处理尸体不能挤出一秒20次的突发。
      if (!consumeBudget(this.ctx.poisonBudgets.corpse, this.ctx.nowMs, LIMITS.maxCorpseBurstsPerSec)) {
        this.queue.length = 0; break;
      }
      this.burst(this.queue.shift()!);
    }
    const ctx = this.ctx;
    for (let i = this.waters.length - 1; i >= 0; i--) {
      const water = this.waters[i], z = water.zone;
      if (ctx.nowMs <= z.expiresAt && ctx.nowMs >= z.nextTickAt) {
        z.nextTickAt += water.tickMs;
        ctx.enemies.grid.queryRadius(z.x, z.y, z.radius + ctx.enemies.maxRadius, this.nearby);
        for (const enemy of this.nearby) {
          if (!ctx.enemies.isAlive(enemy) || !inCircle(z.x, z.y, z.radius, enemy.x, enemy.y, enemy.radius)) continue;
          if (!ctx.passGate(enemy.id, 'fushi_plague_water', water.tickMs)) continue;
          if (!consumeBudget(ctx.poisonBudgets.spread, ctx.nowMs, LIMITS.maxContagionPerSec)) break;
          applyPoison(enemy.poison, water.stacks, POISON_SOURCE_INDEX.fushi_plague, POISON_V4, ctx.stats.poisonDurationBonusMs, water.depth);
        }
      }
      if (ctx.nowMs >= z.expiresAt) { this.pool.release(z); this.waters.splice(i, 1); }
    }
    this.graphics.clear();
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const flash = this.flashes[i];
      if (ctx.nowMs >= flash.expiresAt) { this.flashes.splice(i, 1); continue; }
      this.graphics.lineStyle(4, 0xaa00ff, (flash.expiresAt - ctx.nowMs) / 180).strokeCircle(flash.x, flash.y, flash.radius);
    }
  }

  private burst(corpse: Corpse): void {
    const p = corpse.params, ctx = this.ctx;
    const damage = p.damage + corpse.stacks * p.perStack;
    const stacks = plagueSpreadStacks(corpse.stacks, p.spreadRatio);
    ctx.enemies.grid.queryRadius(corpse.x, corpse.y, p.radius + ctx.enemies.maxRadius, this.nearby);
    // 使用快照数组；本次命中会产生新死亡记录，但不在这里递归结算。
    for (const enemy of [...this.nearby]) {
      if (!ctx.enemies.isAlive(enemy) || !inCircle(corpse.x, corpse.y, p.radius, enemy.x, enemy.y, enemy.radius)) continue;
      if (stacks > 0 && consumeBudget(ctx.poisonBudgets.spread, ctx.nowMs, LIMITS.maxContagionPerSec)) {
        applyPoison(enemy.poison, stacks, POISON_SOURCE_INDEX.fushi_plague, POISON_V4, ctx.stats.poisonDurationBonusMs, corpse.depth);
      }
      ctx.hitEnemy(enemy, damage, { id: 'fushi_plague', school: 'poison', source: 'trigger', fromTrigger: true,
        plagueDepth: corpse.depth, color: 0xaa00ff, hpDamagePct: 0, poisonStacks: 0, poisonSource: 0 });
    }
    this.placeWater(corpse);
    if (this.flashes.length >= LIMITS.maxTriggerVisuals) this.flashes.shift();
    this.flashes.push({ x: corpse.x, y: corpse.y, radius: p.radius, expiresAt: ctx.nowMs + 180 });
  }

  private placeWater(corpse: Corpse): void {
    const p = corpse.params;
    if (this.waters.length >= p.maxWater) this.pool.release(this.waters.shift()!.zone);
    const zone = this.pool.acquire();
    if (!zone) return;
    Object.assign(zone, { x: corpse.x, y: corpse.y, radius: p.waterRadius,
      nextTickAt: this.ctx.nowMs + p.waterTickMs, expiresAt: this.ctx.nowMs + p.waterLifetimeMs, school: 'poison' });
    zone.graphics.clear().setPosition(zone.x, zone.y).setScale(1).setVisible(true)
      .fillStyle(0x1b5e20, 0.4).fillCircle(0, 0, zone.radius).lineStyle(2, 0xaa00ff, 0.6).strokeCircle(0, 0, zone.radius);
    this.waters.push({ zone, depth: corpse.depth, stacks: corpse.waterStacks, tickMs: p.waterTickMs });
  }

  get counts(): { queued: number; water: number; flashes: number } {
    return { queued: this.queue.length, water: this.waters.length, flashes: this.flashes.length };
  }

  private clear(): void {
    for (const water of this.waters) this.pool.release(water.zone);
    this.waters.length = 0; this.queue.length = 0; this.flashes.length = 0;
    this.graphics.clear();
  }

  destroy(): void { this.clear(); this.graphics.destroy(); }
}
