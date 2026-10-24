import type Phaser from 'phaser';
import type { AttackParams, ZoneParams } from '../../data/types';
import { densestPoint, inCircle } from '../../systems/geometry';
import { findNearest } from '../../systems/targeting';
import { advanceTrail, type TrailState } from '../../systems/trail';
import type { AttackSource, CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import { zonePoolOf, type Zone, type ZonePool } from '../ZonePool';
import type { AttackBehavior } from './AttackBehavior';

const RETARGET_MS = 100;
const DEFAULT_SEARCH = 400;

// 地面区域行为：定时在指定位置生成区域，区域内按间隔结算；可附带移动毒径。
// 同一敌人从本功法受影响的间隔为 tickMs（多块区域重叠不叠加）
export class ZoneBehavior implements AttackBehavior {
  private params!: ZoneParams;
  private readonly pool: ZonePool;
  private timerMs = 0;
  private readonly clouds: Zone[] = [];
  private readonly trail: Zone[] = [];
  private readonly trailState: TrailState = { travelled: 0 };
  private lastX = NaN;
  private lastY = NaN;
  private readonly nearby: Enemy[] = [];

  constructor(scene: Phaser.Scene, private readonly def: AttackSource, params: AttackParams) {
    this.pool = zonePoolOf(scene);
    this.configure(params);
  }

  configure(params: AttackParams): void {
    if (params.kind !== 'zone') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
  }

  advance(ms: number): void {
    this.timerMs = Math.max(0, this.timerMs - ms);
  }

  /** 当前区域数（e2e 读取） */
  get counts(): { clouds: number; trail: number } {
    return { clouds: this.clouds.length, trail: this.trail.length };
  }

  update(dtMs: number, ctx: CombatContext): void {
    const p = this.params;
    const now = ctx.nowMs;
    this.updateTrail(ctx, now);
    this.timerMs -= dtMs;
    if (this.timerMs <= 0) this.timerMs = this.spawnCloud(ctx, now) ? p.cooldownMs : RETARGET_MS;
    this.tickAll(this.clouds, ctx, now, true);
    this.tickAll(this.trail, ctx, now, false);
  }

  private updateTrail(ctx: CombatContext, now: number): void {
    const t = this.params.trail;
    const { x, y } = ctx.player;
    const moved = Number.isNaN(this.lastX) ? 0 : Math.hypot(x - this.lastX, y - this.lastY);
    this.lastX = x;
    this.lastY = y;
    if (!t) return;
    const count = Math.min(2, advanceTrail(this.trailState, moved, t.spacing));
    for (let i = 0; i < count; i++) this.place(this.trail, t.maxActive, x, y, t.radius, t.lifetimeMs, now, false);
  }

  private spawnCloud(ctx: CombatContext, now: number): boolean {
    const p = this.params;
    const { x, y } = ctx.player;
    let at: { x: number; y: number } = { x, y };
    if (p.placement !== 'self') {
      ctx.enemies.grid.queryRadius(x, y, p.searchRadius ?? DEFAULT_SEARCH, this.nearby);
      const alive = this.nearby.filter((e) => ctx.enemies.isAlive(e));
      const target = p.placement === 'densest' ? densestPoint(alive, p.radius) : findNearest(x, y, alive, p.searchRadius ?? DEFAULT_SEARCH);
      if (!target) return false;
      at = { x: target.x, y: target.y };
    }
    const zone = this.place(this.clouds, p.maxActive ?? 8, at.x, at.y, p.radius, p.lifetimeMs, now, true);
    if (zone && p.burstDamage) this.hitInside(zone, p.burstDamage, ctx);
    return true;
  }

  /** 放一块区域；本功法的区域到上限时回收最旧的一块 */
  private place(list: Zone[], max: number, x: number, y: number, radius: number, lifetimeMs: number, now: number, cloud: boolean): Zone | null {
    if (list.length >= max) this.pool.release(list.shift()!);
    const zone = this.pool.acquire();
    if (!zone) return null;
    Object.assign(zone, { x, y, radius, expiresAt: now + lifetimeMs, nextTickAt: now });
    const g = zone.graphics.clear().setPosition(x, y).setVisible(true).setScale(1);
    if (cloud) {
      const points = Array.from({ length: 8 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 4) * radius, y: Math.sin((i * Math.PI) / 4) * radius }));
      g.fillStyle(this.def.color, 0.22).fillPoints(points, true).lineStyle(2, this.def.color, 0.6).strokePoints(points, true);
    } else {
      g.fillStyle(this.def.color, 0.28).fillCircle(0, 0, radius);
    }
    list.push(zone);
    return zone;
  }

  private tickAll(list: Zone[], ctx: CombatContext, now: number, breathe: boolean): void {
    for (let i = list.length - 1; i >= 0; i--) {
      const zone = list[i];
      if (now >= zone.expiresAt) {
        this.pool.release(zone);
        list.splice(i, 1);
        continue;
      }
      if (breathe) zone.graphics.setScale(1 + 0.04 * Math.sin(now / 250));
      if (now < zone.nextTickAt) continue;
      zone.nextTickAt = now + this.params.tickMs;
      this.hitInside(zone, this.params.damage, ctx);
    }
  }

  private hitInside(zone: Zone, damage: number, ctx: CombatContext): void {
    ctx.enemies.grid.queryRadius(zone.x, zone.y, zone.radius + ctx.enemies.maxRadius, this.nearby);
    for (const enemy of this.nearby) {
      if (!ctx.enemies.isAlive(enemy) || !inCircle(zone.x, zone.y, zone.radius, enemy.x, enemy.y, enemy.radius)) continue;
      if (!ctx.passGate(enemy.id, this.def.id, this.params.tickMs)) continue;
      ctx.hitEnemy(enemy, damage, this.def);
    }
  }

  destroy(): void {
    for (const zone of [...this.clouds, ...this.trail]) this.pool.release(zone);
    this.clouds.length = 0;
    this.trail.length = 0;
  }
}
