import Phaser from 'phaser';
import { PROJECTILE_SPLIT } from '../data/techniques/sword';
import type { ArtifactDef } from '../data/artifacts/types';
import type { CombatContext } from './CombatContext';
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
  source: ArtifactDef | null;
  /** 已命中的敌人 id，防止同一投射物重复命中 */
  hit: Set<number>;
  alive: boolean;
  canSplit: boolean;
}

export interface FireOptions {
  angle: number;
  speed: number;
  range: number;
  /** 法宝本身伤害（未计算属性加成，结算由 CombatContext 负责） */
  damage: number;
  pierce: number;
  canSplit?: boolean;
}

const HIT_RADIUS = 10;

// 投射物对象池，所有投射物类法宝共用
export class ProjectileManager {
  private readonly items: Projectile[] = [];
  private readonly candidates: Enemy[] = [];
  private readonly processing: Projectile[] = [];

  constructor(scene: Phaser.Scene, capacity: number) {
    for (let i = 0; i < capacity; i++) {
      const sprite = scene.add.image(0, 0, TEX.sword).setVisible(false).setActive(false).setDepth(20).setAlpha(0.85);
      this.items.push({
        sprite, x: 0, y: 0, vx: 0, vy: 0, travelled: 0, range: 0, damage: 0, pierceLeft: 0,
        source: null, hit: new Set(), alive: false, canSplit: false,
      });
    }
  }

  /** 池已满时返回 false */
  fire(source: ArtifactDef, x: number, y: number, o: FireOptions): boolean {
    const p = this.items.find((s) => !s.alive);
    if (!p) return false;
    p.alive = true;
    p.canSplit = o.canSplit ?? true;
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
      const before = p.travelled;
      const mx = p.vx * dtSec;
      const my = p.vy * dtSec;
      p.x += mx;
      p.y += my;
      p.travelled += Math.hypot(mx, my);
      if (p.canSplit && ctx.stats.splitDamagePct > 0 && before < PROJECTILE_SPLIT.distance
        && p.travelled >= PROJECTILE_SPLIT.distance && p.range > PROJECTILE_SPLIT.distance) {
        p.canSplit = false;
        if (this.split(p, before, mx, my, ctx.stats.splitDamagePct)) continue;
      }
      if (p.travelled >= p.range) {
        this.release(p);
        continue;
      }
      p.sprite.setPosition(p.x, p.y);
      this.checkHits(p, ctx);
    }
  }

  private split(p: Projectile, before: number, mx: number, my: number, damagePct: number): boolean {
    // 回收原飞剑后可复用其槽位，还需至少一个空位才能原子地生成两道。
    if (!this.items.some(item => !item.alive)) return false;
    const fraction = (PROJECTILE_SPLIT.distance - before) / Math.hypot(mx, my);
    const x = p.x - mx + mx * fraction;
    const y = p.y - my + my * fraction;
    const angle = Math.atan2(p.vy, p.vx);
    const source = p.source!;
    const options = { speed: Math.hypot(p.vx, p.vy), range: p.range - PROJECTILE_SPLIT.distance,
      damage: p.damage * damagePct, pierce: p.pierceLeft, canSplit: false };
    this.release(p);
    for (const offset of [-PROJECTILE_SPLIT.angle, PROJECTILE_SPLIT.angle]) this.fire(source, x, y, { ...options, angle: angle + offset });
    return true;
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
      ctx.hitEnemy(e, p.damage, p.source!);
      p.pierceLeft -= 1;
      if (p.pierceLeft < 0) {
        this.release(p);
        return;
      }
    }
  }

  private release(p: Projectile): void {
    p.alive = false;
    p.source = null;
    p.sprite.setVisible(false).setActive(false);
  }
}
