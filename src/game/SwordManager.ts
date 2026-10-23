import Phaser from 'phaser';
import type { FlyingSwordLevel } from '../data/artifacts';
import type { Enemy, EnemyManager } from './EnemyManager';
import { TEX } from './textures';

interface Sword {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  travelled: number;
  range: number;
  damage: number;
  pierceLeft: number;
  /** 已命中的敌人 id，防止同一把剑重复命中 */
  hit: Set<number>;
  alive: boolean;
}

const SWORD_HIT_RADIUS = 10;

// 飞剑（投射物）对象池
export class SwordManager {
  private readonly swords: Sword[] = [];
  private readonly candidates: Enemy[] = [];

  constructor(scene: Phaser.Scene, capacity: number) {
    for (let i = 0; i < capacity; i++) {
      const sprite = scene.add.image(0, 0, TEX.sword).setVisible(false).setActive(false).setDepth(20).setAlpha(0.85);
      this.swords.push({ sprite, x: 0, y: 0, vx: 0, vy: 0, travelled: 0, range: 0, damage: 0, pierceLeft: 0, hit: new Set(), alive: false });
    }
  }

  /** 池已满时返回 false */
  fire(x: number, y: number, angle: number, level: FlyingSwordLevel, damage: number): boolean {
    const sword = this.swords.find((s) => !s.alive);
    if (!sword) return false;
    sword.alive = true;
    sword.x = x;
    sword.y = y;
    sword.vx = Math.cos(angle) * level.speed;
    sword.vy = Math.sin(angle) * level.speed;
    sword.travelled = 0;
    sword.range = level.range;
    sword.damage = damage;
    sword.pierceLeft = level.pierce;
    sword.hit.clear();
    sword.sprite.setPosition(x, y).setRotation(angle).setVisible(true).setActive(true);
    return true;
  }

  update(dtSec: number, enemies: EnemyManager, onKill: (x: number, y: number) => void): void {
    for (const s of this.swords) {
      if (!s.alive) continue;
      const mx = s.vx * dtSec;
      const my = s.vy * dtSec;
      s.x += mx;
      s.y += my;
      s.travelled += Math.hypot(mx, my);
      if (s.travelled >= s.range) {
        this.release(s);
        continue;
      }
      s.sprite.setPosition(s.x, s.y);
      this.checkHits(s, enemies, onKill);
    }
  }

  private checkHits(s: Sword, enemies: EnemyManager, onKill: (x: number, y: number) => void): void {
    enemies.grid.queryRadius(s.x, s.y, SWORD_HIT_RADIUS + 32, this.candidates);
    for (const e of this.candidates) {
      if (!enemies.isAlive(e) || s.hit.has(e.id)) continue;
      const r = e.radius + SWORD_HIT_RADIUS;
      const dx = e.x - s.x;
      const dy = e.y - s.y;
      if (dx * dx + dy * dy > r * r) continue;
      s.hit.add(e.id);
      const ex = e.x;
      const ey = e.y;
      if (enemies.damage(e, s.damage)) onKill(ex, ey);
      s.pierceLeft -= 1;
      if (s.pierceLeft < 0) {
        this.release(s);
        return;
      }
    }
  }

  private release(s: Sword): void {
    s.alive = false;
    s.sprite.setVisible(false).setActive(false);
  }
}
