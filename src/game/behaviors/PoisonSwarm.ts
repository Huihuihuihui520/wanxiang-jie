import type Phaser from 'phaser';
import type { AttackExtras } from '../../systems/attackParams';
import { canMergeClouds, crawl, swarmTarget } from '../../systems/poisonSpirits';
import type { CombatContext } from '../CombatContext';
import type { Zone, ZonePool } from '../ZonePool';

const motherSets = new WeakMap<Phaser.Scene, Set<Zone>>();
interface Cloud { baseRadius: number; mother: boolean }

/** 云团归原功法结算，母云数量在场景内共享，合并不复乘半径和频率。 */
export class PoisonSwarm {
  private rule?: AttackExtras['swarm'];
  private readonly clouds = new Map<Zone, Cloud>();
  private readonly mothers: Set<Zone>;
  private lastAt: number | undefined;
  constructor(scene: Phaser.Scene, private readonly pool: ZonePool, private readonly color: number) {
    let mothers = motherSets.get(scene); if (!mothers) { mothers = new Set(); motherSets.set(scene, mothers); }
    this.mothers = mothers;
  }
  configure(rule?: AttackExtras['swarm']): void {
    if (!rule && this.rule) for (const [zone, info] of this.clouds) { zone.radius = info.baseRadius; this.draw(zone); }
    if (!rule) this.clear(); this.rule = rule;
  }
  get motherCount(): number { return this.mothers.size; }
  forget(zone: Zone): void { this.mothers.delete(zone); this.clouds.delete(zone); }
  interval(zone: Zone, base: number): number { return this.clouds.get(zone)?.mother ? base / this.rule!.frequencyMul : base; }
  update(ctx: CombatContext, zones: Zone[]): void {
    const dt = this.lastAt === undefined ? 0 : Math.max(0, ctx.nowMs - this.lastAt); this.lastAt = ctx.nowMs;
    if (!this.rule) return;
    for (const zone of this.mothers) if (!zone.active || zone.expiresAt <= ctx.nowMs) this.mothers.delete(zone);
    const living = ctx.enemies.active.filter(e => ctx.enemies.isAlive(e));
    for (const zone of zones) {
      if (!zone.active || zone.expiresAt <= ctx.nowMs) continue;
      const existed = this.clouds.has(zone);
      if (!existed) this.clouds.set(zone, { baseRadius: zone.radius, mother: false });
      const target = swarmTarget(zone, living);
      if (target) { Object.assign(zone, crawl(zone, target, this.rule.speed, existed ? dt : 0)); zone.graphics.setPosition(zone.x, zone.y); }
    }
    for (const a of [...zones]) for (const b of [...zones]) {
      if (a === b || !zones.includes(a) || !zones.includes(b) || a.expiresAt <= ctx.nowMs || b.expiresAt <= ctx.nowMs) continue;
      const ia = this.clouds.get(a)!, ib = this.clouds.get(b)!;
      if (Math.hypot(a.x - b.x, a.y - b.y) > a.radius + b.radius || !canMergeClouds(this.mothers.size, ia.mother || ib.mother)) continue;
      const keep = ib.mother ? b : a, drop = keep === a ? b : a;
      const baseRadius = Math.max(ia.baseRadius, ib.baseRadius);
      Object.assign(keep, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, radius: baseRadius * this.rule.radiusMul,
        expiresAt: Math.max(a.expiresAt, b.expiresAt), nextTickAt: Math.min(a.nextTickAt, b.nextTickAt) });
      this.forget(drop); zones.splice(zones.indexOf(drop), 1); this.pool.release(drop);
      this.clouds.set(keep, { baseRadius, mother: true }); this.mothers.add(keep); this.draw(keep);
    }
  }
  private draw(zone: Zone): void {
    const points = Array.from({ length: 8 }, (_, i) => ({ x: Math.cos(i * Math.PI / 4) * zone.radius, y: Math.sin(i * Math.PI / 4) * zone.radius }));
    zone.graphics.clear().setPosition(zone.x, zone.y).setScale(1).setVisible(true)
      .fillStyle(this.color, 0.28).fillPoints(points, true).lineStyle(2, this.color, 0.7).strokePoints(points, true);
  }
  clear(): void { for (const zone of this.clouds.keys()) this.mothers.delete(zone); this.clouds.clear(); this.lastAt = undefined; }
}
