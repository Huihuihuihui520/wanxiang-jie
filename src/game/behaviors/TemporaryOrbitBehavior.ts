import type Phaser from 'phaser';
import { LIMITS } from '../../config/limits';
import type { AttackParams, OrbitParams } from '../../data/types';
import type { AttackExtras } from '../../systems/attackParams';
import { inCircle, orbitPositions } from '../../systems/geometry';
import { orbitExpired, orbitRetirement } from '../../systems/temporaryOrbit';
import type { AttackSource, CombatContext } from '../CombatContext';
import { TEX } from '../textures';
import { zonePoolOf, type Zone } from '../ZonePool';
import type { AttackBehavior } from './AttackBehavior';

interface Entity { createdAt: number; image?: Phaser.GameObjects.Image; zone?: Zone; release(): void;
  hits: Map<number, { generation: number; readyAt: number }> }
const shared = new WeakMap<Phaser.Scene, Entity[]>();

/** 周天保留每次出手和冷却，实体按真实局内时间存在4秒。 */
export class TemporaryOrbitBehavior implements AttackBehavior {
  private params!: OrbitParams;
  private rule!: NonNullable<AttackExtras['zhoutian']>;
  private readonly entities: Entity[] = [];
  private timer = 0;
  private phase = 0;
  constructor(private readonly scene: Phaser.Scene, private readonly source: AttackSource, params: AttackParams, extras: AttackExtras) {
    if (!shared.has(scene)) shared.set(scene, []);
    this.configure(params, extras);
  }
  configure(params: AttackParams, extras: AttackExtras): void {
    if (params.kind !== 'orbit' || !extras.zhoutian) throw new Error('周天参数不匹配');
    this.params = params; this.rule = extras.zhoutian;
  }
  advance(ms: number): void { this.timer = Math.max(0, this.timer - ms); }
  get count(): number { return this.entities.length; }
  update(dt: number, ctx: CombatContext): void {
    for (const e of [...this.entities]) if (orbitExpired(ctx.nowMs, e.createdAt, this.rule.lifetimeMs)) e.release();
    this.timer -= dt;
    if (this.timer <= 0) {
      const target = !this.rule.requiresTarget || ctx.enemies.active.some(e => ctx.enemies.isAlive(e)
        && Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y) <= this.rule.searchRange);
      if (target) {
        for (let i = 0; i < Math.min(LIMITS.maxZhoutianEntities, this.params.count); i++) this.spawn(ctx);
        ctx.events.emit('cast', { source: this.source, ...ctx.player, angle: this.phase });
      }
      this.timer = target ? this.rule.cooldownMs : 100;
    }
    this.phase = (this.phase + this.params.angularSpeed * dt / 1000) % (2 * Math.PI);
    const positions = orbitPositions(ctx.player.x, ctx.player.y, this.entities.length, this.params.radius, this.phase);
    this.entities.forEach((e, i) => {
      const p = positions[i], radius = this.rule.zoneRadius ?? 12;
      e.image?.setPosition(p.x, p.y).setRotation(this.phase + i * 2 * Math.PI / this.entities.length);
      if (e.zone) { Object.assign(e.zone, p); e.zone.graphics.setPosition(p.x, p.y); }
      for (const [id, state] of e.hits) if (state.readyAt <= ctx.nowMs) e.hits.delete(id);
      for (const enemy of [...ctx.enemies.active]) {
        if (!ctx.enemies.isAlive(enemy) || e.hits.get(enemy.id)?.generation === enemy.generation
          || !inCircle(p.x, p.y, radius, enemy.x, enemy.y, enemy.radius)) continue;
        if (this.rule.zoneRadius !== undefined && !ctx.passGate(enemy.id, this.source.id, this.params.hitIntervalMs)) continue;
        e.hits.set(enemy.id, { generation: enemy.generation, readyAt: ctx.nowMs + this.params.hitIntervalMs });
        ctx.hitEnemy(enemy, this.params.damage, this.source);
      }
    });
    // 同一Issue后续的锁龙通过场景事件接入，当前PR不依赖其实现。
    this.scene.events.emit('temporary-orbit-nodes', ctx, this.source, positions, this.params.damage);
  }
  private spawn(ctx: CombatContext): void {
    const all = shared.get(this.scene)!;
    for (const old of orbitRetirement(all)) old.release();
    const zone = this.rule.zoneRadius === undefined ? undefined : zonePoolOf(this.scene).acquire() ?? undefined;
    if (this.rule.zoneRadius !== undefined && !zone) return;
    const image = zone ? undefined : this.scene.add.image(0, 0, TEX.sword).setTint(this.source.color).setDepth(20);
    if (zone) {
      Object.assign(zone, { ...ctx.player, radius: this.rule.zoneRadius, expiresAt: ctx.nowMs + this.rule.lifetimeMs,
        nextTickAt: Infinity, school: this.source.school });
      zone.graphics.clear().setScale(1).setVisible(true).fillStyle(this.source.color, 0.25).fillCircle(0, 0, zone.radius);
    }
    const entity: Entity = { createdAt: ctx.nowMs, zone, image, hits: new Map(), release: () => {
      image?.destroy(); if (zone) zonePoolOf(this.scene).release(zone);
      const local = this.entities.indexOf(entity); if (local >= 0) this.entities.splice(local, 1);
      const global = all.indexOf(entity); if (global >= 0) all.splice(global, 1);
    } };
    all.push(entity); this.entities.push(entity);
  }
  destroy(): void { for (const e of [...this.entities]) e.release(); this.scene.events.emit('temporary-orbit-ended', this.source.id); }
}
