import Phaser from 'phaser';
import { findBounceTarget } from '../systems/targeting';
import type { GuParams, MissileParams } from '../data/types';
import { waveStep } from '../systems/bodyAux';
import { onSegment } from '../systems/geometry';
import { admitVolleyHit, type VolleyBudget } from '../systems/swordAux';
import type { AttackSource, CombatContext } from './CombatContext';
import type { Enemy } from './EnemyManager';
import { missileTexture, TEX } from './textures';
import { WaveBursts } from './WaveBursts';
import { GuController, type GuState } from './GuController';
import { beginSwordReturn, updateSwordReturn, type SwordReturn } from './effects/branches/sword_chain';
import { swordBounceCount } from '../systems/swordBranches';
import { rankOf } from '../systems/debuffs';

export interface Projectile {
  flashHoldMs?: number;
  chainReturnMs?: number;
  swordReturn?: SwordReturn;
  gu?: GuState;
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  travelled: number;
  range: number;
  damage: number;
  pierceLeft: number;
  source: AttackSource | null;
  /** 已命中的敌人 id，防止同一投射物重复命中 */
  hit: Set<number>;
  alive: boolean;
  bouncesLeft: number;
  bounceMul: number;
  bounceRange: number;
  /** 折返（归宗）的回程伤害倍率；0 表示不折返 */
  returnMul: number;
  returned: boolean;
  volley?: VolleyBudget;
  wave?: MissileParams['wave'];
  hitRadius: number;
  scaleY: number;
}

export interface FireOptions {
  flashHoldMs?: number;
  chainReturnMs?: number;
  gu?: GuParams;
  wave?: MissileParams['wave'];
  volley?: VolleyBudget;
  /** 同一来源的同屏实体上限 */
  maxActive?: number;
  angle: number;
  speed: number;
  range: number;
  /** 功法本身伤害（未计算属性加成，结算由 CombatContext 负责） */
  damage: number;
  pierce: number;
  /** 命中半径（默认 10） */
  hitRadius?: number;
  /** 垂直于飞行方向的缩放比例（默认 1） */
  scaleY?: number;
  /** 命中数用完后的弹射次数、每次的伤害倍率与搜索半径（连锁、连珠） */
  bounces?: number;
  bounceDamageMul?: number;
  bounceRange?: number;
  /** 飞到尽头或命中数用完后沿原路飞回，回程伤害倍率（归宗） */
  returnDamageMul?: number;
}

const HIT_RADIUS = 10;

// 投射物对象池，所有投射物类功法共用
export class ProjectileManager {
  private readonly items: Projectile[] = [];
  private readonly candidates: Enemy[] = [];
  private readonly landHits: Enemy[] = [];
  private readonly processing: Projectile[] = [];
  private readonly bursts: WaveBursts;
  private readonly guController: GuController;
  private readonly flashGraphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, capacity: number) {
    this.flashGraphics = scene.add.graphics().setDepth(22);
    this.bursts = new WaveBursts(scene);
    this.guController = new GuController(this.items, (p) => this.release(p), (x, y, radius, color) => this.bursts.add(x, y, radius, color));
    for (let i = 0; i < capacity; i++) {
      const sprite = scene.add.image(0, 0, TEX.sword).setVisible(false).setActive(false).setDepth(20).setAlpha(0.85);
      this.items.push({
        sprite, x: 0, y: 0, vx: 0, vy: 0, travelled: 0, range: 0, damage: 0, pierceLeft: 0,
        source: null, hit: new Set(), alive: false, bouncesLeft: 0, bounceMul: 1, bounceRange: 0, returnMul: 0, returned: false,
        hitRadius: HIT_RADIUS, scaleY: 1,
      });
    }
  }

  /** 池已满时返回 false */
  fire(source: AttackSource, x: number, y: number, o: FireOptions): boolean {
    const maxActive = o.gu?.maxActive ?? o.wave?.maxActive ?? o.maxActive;
    if (maxActive !== undefined && this.countSource(source.id) >= maxActive) return false;
    const p = this.items.find((s) => !s.alive);
    if (!p) return false;
    p.alive = true;
    p.flashHoldMs = o.flashHoldMs;
    p.source = source;
    p.volley = o.volley;
    p.wave = o.wave;
    p.gu = o.gu ? { params: o.gu, target: null, generation: 0, flightMs: 0, ageMs: null } : undefined;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(o.angle) * o.speed;
    p.vy = Math.sin(o.angle) * o.speed;
    p.travelled = 0;
    p.range = o.range;
    p.damage = o.damage;
    p.pierceLeft = o.pierce;
    p.bouncesLeft = swordBounceCount(o.bounces ?? 0);
    p.chainReturnMs = o.chainReturnMs;
    p.swordReturn = undefined;
    p.bounceMul = o.bounceDamageMul ?? 1;
    p.bounceRange = o.bounceRange ?? 150;
    p.returnMul = o.returnDamageMul ?? 0;
    p.returned = false;
    p.hit.clear();
    p.hitRadius = o.hitRadius ?? HIT_RADIUS;
    p.scaleY = o.scaleY ?? 1;
    p.sprite.setTexture(missileTexture(source.school)).setScale(1, p.scaleY).setPosition(x, y).setRotation(o.angle).setTint(source.color)
      .setVisible(true).setActive(true);
    if (o.wave) p.sprite.setDisplaySize(24, o.wave.width);
    if (o.gu) p.sprite.setScale(0.7);
    return true;
  }

  update(dtSec: number, ctx: CombatContext): void {
    this.flashGraphics.clear();
    this.bursts.update(dtSec * 1000);
    this.processing.length = 0;
    for (const p of this.items) if (p.alive) this.processing.push(p);
    for (const p of this.processing) {
      if (!p.alive) continue;
      if (p.flashHoldMs !== undefined) { this.updateFlash(p, dtSec * 1000, ctx); continue; }
      if (updateSwordReturn(p, ctx, dtSec, (item) => this.release(item))) continue;
      if (p.gu) { this.guController.update(p, dtSec * 1000, ctx); continue; }
      if (p.wave) { this.updateWave(p, dtSec, ctx); continue; }
      const mx = p.vx * dtSec;
      const my = p.vy * dtSec;
      p.x += mx;
      p.y += my;
      p.travelled += Math.hypot(mx, my);
      if (p.travelled >= p.range) {
        // 毒囊飞到尽头也会落地爆开
        if (p.source?.landRadius) this.land(p, ctx);
        if (!beginSwordReturn(p, ctx) && !this.turnBack(p, ctx)) this.release(p);
        continue;
      }
      p.sprite.setPosition(p.x, p.y);
      this.checkHits(p, ctx);
    }
  }

  /** 悬停后一次结算完整线段，按沿线距离消耗穿透预算，避免敌人数组顺序决定命中。 */
  private updateFlash(p: Projectile, dtMs: number, ctx: CombatContext): void {
    if (p.flashHoldMs! > 0) {
      p.x = ctx.player.x; p.y = ctx.player.y;
      p.sprite.setPosition(p.x, p.y);
      p.flashHoldMs = Math.max(0, p.flashHoldMs! - dtMs);
      if (p.flashHoldMs > 0) return;
    }
    const ax = p.x, ay = p.y, speed = Math.hypot(p.vx, p.vy);
    const ux = speed > 0 ? p.vx / speed : 1, uy = speed > 0 ? p.vy / speed : 0;
    const bx = ax + ux * p.range, by = ay + uy * p.range;
    const targets = ctx.enemies.active.filter(e => ctx.enemies.isAlive(e) && !p.hit.has(e.id)
      && onSegment(ax, ay, bx, by, p.hitRadius, e.x, e.y, e.radius))
      .sort((a, b) => ((a.x - ax) * ux + (a.y - ay) * uy) - ((b.x - ax) * ux + (b.y - ay) * uy));
    this.flashGraphics.lineStyle(5, p.source!.color, 0.9).lineBetween(ax, ay, bx, by);
    for (const enemy of targets) {
      if (!ctx.enemies.isAlive(enemy)) continue;
      p.hit.add(enemy.id); p.x = enemy.x; p.y = enemy.y;
      if (!p.volley || admitVolleyHit(p.volley, enemy.id)) ctx.hitEnemy(enemy, p.damage, p.source!);
      if (--p.pierceLeft < 0) {
        if (!this.bounce(p, ctx) && !this.turnBack(p, ctx)) this.release(p);
        return;
      }
    }
    p.x = bx; p.y = by; p.travelled = p.range;
    if (!this.turnBack(p, ctx)) this.release(p);
  }

  private updateWave(p: Projectile, dtSec: number, ctx: CombatContext): void {
    const wave = p.wave!;
    const speed = Math.hypot(p.vx, p.vy);
    const step = waveStep(p.travelled, p.range, speed, dtSec);
    const ax = p.x, ay = p.y;
    if (speed > 0) { p.x += p.vx / speed * step.distance; p.y += p.vy / speed * step.distance; }
    p.travelled += step.distance;
    p.sprite.setPosition(p.x, p.y);
    const padding = wave.width / 2 + ctx.enemies.maxRadius;
    ctx.enemies.grid.queryRadius((ax + p.x) / 2, (ay + p.y) / 2, step.distance / 2 + padding, this.candidates);
    for (const enemy of this.candidates) {
      if (!ctx.enemies.isAlive(enemy) || p.hit.has(enemy.id)
        || !onSegment(ax, ay, p.x, p.y, wave.width / 2, enemy.x, enemy.y, enemy.radius)) continue;
      p.hit.add(enemy.id);
      ctx.hitEnemy(enemy, p.damage, p.source!);
      p.pierceLeft -= 1;
      // 连珠最后把可命中数改为 1；沿途命中预算耗尽时沿用共用弹射、折返入口。
      if (p.pierceLeft < 0) {
        if (!this.bounce(p, ctx)) this.finishWave(p, ctx);
        return;
      }
    }
    if (!step.ended) return;
    this.finishWave(p, ctx);
  }

  private finishWave(p: Projectile, ctx: CombatContext): void {
    const wave = p.wave!;
    if (!p.returned) {
      this.land(p, ctx, wave.burstRadius, wave.burstDamage);
      this.bursts.add(p.x, p.y, wave.burstRadius, p.source!.color);
    }
    if (!this.turnBack(p, ctx)) this.release(p);
  }

  private checkHits(p: Projectile, ctx: CombatContext): void {
    const hitRadius = p.hitRadius ?? HIT_RADIUS;
    ctx.enemies.grid.queryRadius(p.x, p.y, hitRadius + 32, this.candidates);
    for (const e of this.candidates) {
      if (!ctx.enemies.isAlive(e) || p.hit.has(e.id)) continue;
      const r = e.radius + hitRadius;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (dx * dx + dy * dy > r * r) continue;
      p.hit.add(e.id);
      if (p.source!.landRadius) {
        // 落地范围判定：对半径内（含命中目标）结算一次后消失，不再穿透
        this.land(p, ctx);
        this.release(p);
        return;
      }
      if (!p.volley || admitVolleyHit(p.volley, e.id)) ctx.hitEnemy(e, p.damage, p.source!);
      if (p.chainReturnMs && rankOf(e.def) !== 'normal') p.swordReturn = { target: e, generation: e.generation, firstHitAtMs: ctx.nowMs };
      p.pierceLeft -= 1;
      if (p.pierceLeft < 0) {
        if (!this.bounce(p, ctx) && !beginSwordReturn(p, ctx) && !this.turnBack(p, ctx)) this.release(p);
        return;
      }
    }
  }

  /** 命中数用完后折向附近未命中的敌人（每次只再命中 1 个） */
  private bounce(p: Projectile, ctx: CombatContext): boolean {
    if (p.bouncesLeft <= 0) return false;
    ctx.enemies.grid.queryRadius(p.x, p.y, p.bounceRange, this.candidates);
    const alive = this.candidates.filter((e) => ctx.enemies.isAlive(e));
    const target = findBounceTarget(p.x, p.y, alive, p.bounceRange, p.hit);
    if (!target) return false;
    const speed = Math.hypot(p.vx, p.vy);
    const angle = Math.atan2(target.y - p.y, target.x - p.x);
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.travelled = 0;
    p.range = p.bounceRange + target.radius;
    p.damage *= p.bounceMul;
    p.pierceLeft = 0;
    p.bouncesLeft -= 1;
    p.sprite.setRotation(angle);
    return true;
  }

  /** 归宗：朝主角当前位置飞回，回程可再次命中路径上的敌人（不限命中数） */
  private turnBack(p: Projectile, ctx: CombatContext): boolean {
    if (p.returnMul <= 0 || p.returned) return false;
    const dx = ctx.player.x - p.x;
    const dy = ctx.player.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return false;
    const speed = Math.hypot(p.vx, p.vy);
    p.vx = (dx / dist) * speed;
    p.vy = (dy / dist) * speed;
    p.travelled = 0;
    p.range = dist;
    p.damage *= p.returnMul;
    p.pierceLeft = Infinity;
    p.returned = true;
    if (!p.wave) p.hit.clear();
    p.sprite.setRotation(Math.atan2(dy, dx));
    return true;
  }

  private land(p: Projectile, ctx: CombatContext, radius = p.source!.landRadius!, damage = p.damage): void {
    ctx.enemies.grid.queryRadius(p.x, p.y, radius + ctx.enemies.maxRadius, this.landHits);
    for (const e of this.landHits) {
      if (!ctx.enemies.isAlive(e)) continue;
      const r = radius + e.radius;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (dx * dx + dy * dy <= r * r) ctx.hitEnemy(e, damage, p.source!);
    }
  }

  private release(p: Projectile): void {
    p.alive = false;
    p.flashHoldMs = undefined;
    p.source = null;
    p.volley = undefined;
    p.wave = undefined;
    p.gu = undefined;
    p.chainReturnMs = undefined;
    p.swordReturn = undefined;
    p.hitRadius = HIT_RADIUS;
    p.scaleY = 1;
    p.sprite.setVisible(false).setActive(false);
  }

  countSource(id: string): number {
    return this.items.reduce((count, p) => count + (p.alive && p.source?.id === id ? 1 : 0), 0);
  }
}
