import type Phaser from 'phaser';
import { LIMITS } from '../../config/limits';
import { BRANCH_PARAMS } from '../../data/branches';
import type { AttackParams, ZoneParams } from '../../data/types';
import type { AttackExtras } from '../../systems/attackParams';
import { contagionTargets } from '../../systems/branchRules';
import { densestPoint, inCircle } from '../../systems/geometry';
import { applyPoison, POISON_V4 } from '../../systems/poison';
import { consumeBudget, createBudget } from '../../systems/rateLimit';
import { findNearest } from '../../systems/targeting';
import { advanceTrail, type TrailState } from '../../systems/trail';
import type { AttackSource, CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import { zonePoolOf, type Zone, type ZonePool } from '../ZonePool';
import type { AttackBehavior } from './AttackBehavior';
import { PoisonSwarm } from './PoisonSwarm';
import { poisonAreaEnds } from '../effects/spirits/dewHooks';
import { placedPoisonTrail, updatePoisonTrail } from '../effects/branches/poison_trail';
import { ChainLinks } from './ChainLinks';
import { pullZones } from './Pull';

const RETARGET_MS = 100;
const DEFAULT_SEARCH = 400;
const CONTAGION = BRANCH_PARAMS.poison_contagion;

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
  private readonly neighbors: Enemy[] = [];
  /** 金丹·传染：null 表示没有该分支 */
  private contagion: AttackExtras['contagion'] = null;
  private readonly ringBudget = createBudget();
  /** 满层毒环：触发伤害，不再叠毒 */
  private ring!: AttackSource;
  private readonly swarm: PoisonSwarm;
  private lastContext?: CombatContext;
  private trailBranch: AttackExtras['poisonTrail'];
  private readonly links: ChainLinks;
  private pull?: AttackExtras['pull'];
  private lastPullAt?: number;

  constructor(scene: Phaser.Scene, private readonly def: AttackSource, params: AttackParams, extras?: AttackExtras) {
    this.pool = zonePoolOf(scene);
    this.swarm = new PoisonSwarm(scene, this.pool, this.def.color);
    this.links = new ChainLinks(scene, this.def);
    this.configure(params, extras);
  }

  configure(params: AttackParams, extras?: AttackExtras): void {
    if (params.kind !== 'zone') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
    this.swarm.configure(extras?.swarm);
    this.trailBranch = extras?.poisonTrail;
    if (!this.trailBranch && params.trail) {
      while (this.trail.length > params.trail.maxActive) this.pool.release(this.trail.shift()!);
      for (const zone of this.trail) {
        zone.radius = params.trail.radius;
        zone.graphics.clear().setPosition(zone.x, zone.y).setScale(1).setVisible(true)
          .fillStyle(this.def.color, 0.28).fillCircle(0, 0, zone.radius);
      }
    }
    this.links.configure(extras?.chain); this.pull = extras?.pull;
    if (!this.pull) this.lastPullAt = undefined;
    this.contagion = extras?.contagion ?? null;
    this.ring = { ...this.def, id: `${this.def.id}:ring`, fromTrigger: true, poisonStacks: 0, debuff: undefined };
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
    this.lastContext = ctx;
    this.updateTrail(ctx, now);
    this.timerMs -= dtMs;
    if (this.timerMs <= 0) this.timerMs = this.spawnCloud(ctx, now) ? p.cooldownMs : RETARGET_MS;
    this.swarm.update(ctx, this.clouds);
    if (this.trailBranch) updatePoisonTrail(ctx, this.clouds, this.trail);
    this.tickAll(this.clouds, ctx, now, true);
    this.tickAll(this.trail, ctx, now, false);
    const zones = [...this.clouds, ...this.trail].filter(z => z.active && z.expiresAt > now);
    this.links.update(ctx, zones, p.damage);
    if (this.pull) {
      pullZones(ctx, this.def, zones, this.pull, this.lastPullAt === undefined ? 0 : Math.max(0, now - this.lastPullAt));
      this.lastPullAt = now;
    }
    if (this.contagion) this.emitRings(ctx);
  }

  private updateTrail(ctx: CombatContext, now: number): void {
    const t = this.params.trail;
    const { x, y } = ctx.player;
    const moved = Number.isNaN(this.lastX) ? 0 : Math.hypot(x - this.lastX, y - this.lastY);
    this.lastX = x;
    this.lastY = y;
    if (!t) return;
    const count = Math.min(2, advanceTrail(this.trailState, moved, t.spacing));
    for (let i = 0; i < count; i++) {
      const zone = this.place(this.trail, t.maxActive, x, y, t.radius, t.lifetimeMs, now, false);
      if (zone && this.trailBranch) placedPoisonTrail(ctx, zone);
    }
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
    if (zone) ctx.events.emit('cast', { source: this.def, x: at.x, y: at.y, angle: 0 });
    return true;
  }

  /** 放一块区域；本功法的区域到上限时回收最旧的一块 */
  private place(list: Zone[], max: number, x: number, y: number, radius: number, lifetimeMs: number, now: number, cloud: boolean): Zone | null {
    if (list.length >= max) {
      const old = list.shift()!, at = { x: old.x, y: old.y };
      this.swarm.forget(old); this.pool.release(old);
      if (this.lastContext) poisonAreaEnds(this.lastContext, this.def, at);
    }
    const zone = this.pool.acquire();
    if (!zone) return null;
    Object.assign(zone, { x, y, radius, expiresAt: now + lifetimeMs, nextTickAt: now, school: this.def.school });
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
        const at = { x: zone.x, y: zone.y };
        this.swarm.forget(zone);
        this.pool.release(zone);
        list.splice(i, 1);
        poisonAreaEnds(ctx, this.def, at);
        continue;
      }
      if (breathe) zone.graphics.setScale(1 + 0.04 * Math.sin(now / 250));
      if (now < zone.nextTickAt) continue;
      zone.nextTickAt = now + this.swarm.interval(zone, this.params.tickMs);
      this.hitInside(zone, this.params.damage, ctx);
    }
  }

  private hitInside(zone: Zone, damage: number, ctx: CombatContext): void {
    ctx.enemies.grid.queryRadius(zone.x, zone.y, zone.radius + ctx.enemies.maxRadius, this.nearby);
    let hits = 0;
    for (const enemy of this.nearby) {
      if (hits >= (this.def.poisonBurst?.maxTargets ?? this.params.maxTargets ?? Infinity)) break;
      if (this.def.poisonBurst && (enemy.poison.stacks <= 0 || enemy.poison.ms <= 0)) continue;
      if (!ctx.enemies.isAlive(enemy) || !inCircle(zone.x, zone.y, zone.radius, enemy.x, enemy.y, enemy.radius)) continue;
      if (this.contagion) this.spread(enemy, ctx);
      if (!ctx.passGate(enemy.id, this.def.id, this.swarm.interval(zone, this.params.tickMs))) continue;
      ctx.hitEnemy(enemy, damage, this.def);
      hits++;
    }
  }

  /** 传染：区域内的染毒敌人把毒层传给附近毒层更少的敌人（同一传染源有间隔，全场每秒有上限） */
  private spread(source: Enemy, ctx: CombatContext): void {
    if (source.poison.stacks <= 0 || !ctx.passGate(source.id, 'contagion', CONTAGION.intervalMs)) return;
    const range = this.contagion!.nascent ? CONTAGION.nascentRange : CONTAGION.range;
    const stacks = this.contagion!.nascent ? CONTAGION.nascentStacks : CONTAGION.stacks;
    ctx.enemies.grid.queryRadius(source.x, source.y, range, this.neighbors);
    const candidates = this.neighbors.filter((e) => e !== source && ctx.enemies.isAlive(e))
      .map((e) => ({ id: e.id, stacks: e.poison.stacks, dist: Math.hypot(e.x - source.x, e.y - source.y), enemy: e }));
    const ids = contagionTargets(source.poison.stacks, candidates, range, CONTAGION.maxTargets);
    for (const id of ids) {
      if (!consumeBudget(ctx.poisonBudgets.spread, ctx.nowMs, LIMITS.maxContagionPerSec)) return;
      const target = candidates.find((c) => c.id === id)!.enemy;
      applyPoison(target.poison, stacks, this.def.poisonSource, POISON_V4, ctx.stats.poisonDurationBonusMs);
    }
  }

  /** 满层敌人定时向周围散发毒环（触发伤害；全场每秒有上限） */
  private emitRings(ctx: CombatContext): void {
    const interval = this.contagion!.nascent ? CONTAGION.nascentRingIntervalMs : CONTAGION.ringIntervalMs;
    // 先取出满层敌人：结算伤害会回收死亡的敌人并改动 active 数组
    const full = ctx.enemies.active.filter((e) => e.poison.stacks >= POISON_V4.maxStacks);
    for (const source of full) {
      if (!ctx.enemies.isAlive(source) || !ctx.passGate(source.id, 'contagion_ring', interval)) continue;
      if (!consumeBudget(this.ringBudget, ctx.nowMs, CONTAGION.ringPerSec)) return;
      const { x, y } = source;
      ctx.enemies.grid.queryRadius(x, y, CONTAGION.ringRadius + ctx.enemies.maxRadius, this.neighbors);
      for (const enemy of [...this.neighbors]) {
        if (enemy === source || !ctx.enemies.isAlive(enemy) || !inCircle(x, y, CONTAGION.ringRadius, enemy.x, enemy.y, enemy.radius)) continue;
        ctx.hitEnemy(enemy, CONTAGION.ringDamage, this.ring);
      }
    }
  }

  destroy(): void {
    this.swarm.clear();
    this.links.destroy();
    for (const zone of [...this.clouds, ...this.trail]) this.pool.release(zone);
    this.clouds.length = 0;
    this.trail.length = 0;
  }
}
