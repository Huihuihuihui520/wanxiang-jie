import Phaser from 'phaser';
import type { EnemyDef } from '../data/enemies';
import { SpatialGrid } from '../systems/spatialGrid';
import type { Vec2 } from '../systems/vec';
import { TEX } from './textures';

export interface Enemy {
  id: number;
  x: number;
  y: number;
  hp: number;
  radius: number;
  sprite: Phaser.GameObjects.Image;
  /** 在 active 数组中的下标，用于 O(1) 移除 */
  index: number;
}

// 敌人对象池 + 空间网格
export class EnemyManager {
  readonly active: Enemy[] = [];
  readonly grid: SpatialGrid<Enemy>;
  private readonly free: Enemy[] = [];
  private readonly neighbors: Enemy[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly def: EnemyDef,
    capacity: number,
    cellSize: number,
  ) {
    this.grid = new SpatialGrid<Enemy>(cellSize);
    for (let i = 0; i < capacity; i++) {
      const sprite = scene.add.image(0, 0, TEX.enemy).setVisible(false).setActive(false).setDepth(10);
      this.free.push({ id: i, x: 0, y: 0, hp: 0, radius: def.radius, sprite, index: -1 });
    }
  }

  get count(): number {
    return this.active.length;
  }

  /** 池已满时返回 false */
  spawn(x: number, y: number, hpMul: number): boolean {
    const enemy = this.free.pop();
    if (!enemy) return false;
    enemy.x = x;
    enemy.y = y;
    enemy.hp = this.def.hp * hpMul;
    enemy.index = this.active.length;
    enemy.sprite.setPosition(x, y).setVisible(true).setActive(true).clearTint();
    this.active.push(enemy);
    return true;
  }

  /** 扣血，死亡时回收并返回 true */
  damage(enemy: Enemy, amount: number): boolean {
    if (enemy.index < 0) return false;
    enemy.hp -= amount;
    if (enemy.hp > 0) {
      enemy.sprite.setTintFill(0xffffff);
      return false;
    }
    this.release(enemy);
    return true;
  }

  isAlive(enemy: Enemy): boolean {
    return enemy.index >= 0;
  }

  /** 追踪目标、互相推开、重建网格 */
  update(dtSec: number, target: Vec2): void {
    const step = this.def.speed * dtSec;
    for (const e of this.active) {
      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        e.x += (dx / len) * step;
        e.y += (dy / len) * step;
      }
    }
    this.rebuildGrid();
    this.separate();
    for (const e of this.active) {
      e.sprite.setPosition(e.x, e.y);
      if (e.sprite.isTinted) e.sprite.clearTint();
    }
    this.rebuildGrid();
  }

  private rebuildGrid(): void {
    this.grid.clear();
    for (const e of this.active) this.grid.insert(e);
  }

  // 简单的单轮分离，避免怪物叠成一个点
  private separate(): void {
    for (const e of this.active) {
      const minDist = e.radius * 2;
      this.grid.queryRadius(e.x, e.y, minDist, this.neighbors);
      for (const o of this.neighbors) {
        if (o === e) continue;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const d = Math.hypot(dx, dy);
        if (d >= minDist || d === 0) continue;
        const push = (minDist - d) / 2;
        e.x += (dx / d) * push;
        e.y += (dy / d) * push;
      }
    }
  }

  private release(enemy: Enemy): void {
    const last = this.active.pop();
    if (last && last !== enemy) {
      this.active[enemy.index] = last;
      last.index = enemy.index;
    }
    enemy.index = -1;
    enemy.sprite.setVisible(false).setActive(false);
    this.free.push(enemy);
  }
}
