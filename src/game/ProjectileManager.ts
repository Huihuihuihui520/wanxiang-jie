import Phaser from 'phaser';
import type { AttackSource, CombatContext } from './CombatContext';
import type { Enemy } from './EnemyManager';
import { TEX } from './textures';

interface Projectile {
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
}

export interface FireOptions {
  angle: number;
  speed: number;
  range: number;
  /** 功法本身伤害（未计算属性加成，结算由 CombatContext 负责） */
  damage: number;
  pierce: number;
}

const HIT_RADIUS = 10;

// 投射物对象池，所有投射物类功法共用
export class ProjectileManager {
  private readonly items: Projectile[] = [];
  private readonly candidates: Enemy[] = [];
  private readonly landHits: Enemy[] = [];
  private readonly processing: Projectile[] = [];

  constructor(scene: Phaser.Scene, capacity: number) {
    for (let i = 0; i < capacity; i++) {
      const sprite = scene.add.image(0, 0, TEX.sword).setVisible(false).setActive(false).setDepth(20).setAlpha(0.85);
      this.items.push({
        sprite, x: 0, y: 0, vx: 0, vy: 0, travelled: 0, range: 0, damage: 0, pierceLeft: 0,
        source: null, hit: new Set(), alive: false,
      });
    }
  }

  /** 池已满时返回 false */
  fire(source: AttackSource, x: number, y: number, o: FireOptions): boolean {
    const p = this.items.find((s) => !s.alive);
    if (!p) return false;
    p.alive = true;
    p.source = source;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(o.angle) * o.speed;
    p.vy = Math.sin(o.angle) * o.speed;
    p.travelled = 0;
    p.range = o.range;
    p.damage = o.damage;
    p.pierceLeft = o.pierce;
    p.hit.clear();
    p.sprite.setPosition(x, y).setRotation(o.angle).setTint(source.color).setVisible(true).setActive(true);
    return true;
  }

  update(dtSec: number, ctx: CombatContext): void {
    this.processing.length = 0;
    for (const p of this.items) if (p.alive) this.processing.push(p);
    for (const p of this.processing) {
      if (!p.alive) continue;
      const mx = p.vx * dtSec;
      const my = p.vy * dtSec;
      p.x += mx;
      p.y += my;
      p.travelled += Math.hypot(mx, my);
      if (p.travelled >= p.range) {
        // 毒囊飞到尽头也会落地爆开
        if (p.source?.landRadius) this.land(p, ctx);
        this.release(p);
        continue;
      }
      p.sprite.setPosition(p.x, p.y);
      this.checkHits(p, ctx);
    }
  }

  private checkHits(p: Projectile, ctx: CombatContext): void {
    ctx.enemies.grid.queryRadius(p.x, p.y, HIT_RADIUS + 32, this.candidates);
    for (const e of this.candidates) {
      if (!ctx.enemies.isAlive(e) || p.hit.has(e.id)) continue;
      const r = e.radius + HIT_RADIUS;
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
      ctx.hitEnemy(e, p.damage, p.source!);
      p.pierceLeft -= 1;
      if (p.pierceLeft < 0) {
        this.release(p);
        return;
      }
    }
  }

  private land(p: Projectile, ctx: CombatContext): void {
    const radius = p.source!.landRadius!;
    ctx.enemies.grid.queryRadius(p.x, p.y, radius + ctx.enemies.maxRadius, this.landHits);
    for (const e of this.landHits) {
      if (!ctx.enemies.isAlive(e)) continue;
      const r = radius + e.radius;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (dx * dx + dy * dy <= r * r) ctx.hitEnemy(e, p.damage, p.source!);
    }
  }

  private release(p: Projectile): void {
    p.alive = false;
    p.source = null;
    p.sprite.setVisible(false).setActive(false);
  }
}
