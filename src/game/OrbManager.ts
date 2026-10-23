import Phaser from 'phaser';
import { farthestAliveIndex, orbScale } from '../systems/orbs';
import { TEX } from './textures';

interface Orb {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  value: number;
  alive: boolean;
  /** 进入拾取范围后被吸向主角 */
  magnet: boolean;
}

/** 被吸附时的飞行速度（像素/秒） */
const MAGNET_SPEED = 650;

// 灵气珠对象池
export class OrbManager {
  private readonly orbs: Orb[] = [];
  /** 上一帧主角位置，用于池满时挑选回收对象 */
  private playerX = 0;
  private playerY = 0;

  constructor(scene: Phaser.Scene, capacity: number) {
    for (let i = 0; i < capacity; i++) {
      const sprite = scene.add.image(0, 0, TEX.orb).setVisible(false).setActive(false).setDepth(5);
      this.orbs.push({ sprite, x: 0, y: 0, value: 0, alive: false, magnet: false });
    }
  }

  /**
   * 池已满时，回收离主角最远的灵气珠：把它移到掉落点并合并数值。
   * 这样新击杀处总能看到灵气珠，且灵气总量不丢失。
   */
  drop(x: number, y: number, value: number): void {
    let orb = this.orbs.find((o) => !o.alive);
    let total = value;
    if (!orb) {
      const index = farthestAliveIndex(this.orbs, this.playerX, this.playerY);
      if (index < 0) return;
      orb = this.orbs[index];
      total += orb.value;
    }
    orb.alive = true;
    orb.magnet = false;
    orb.x = x;
    orb.y = y;
    orb.value = total;
    orb.sprite.setPosition(x, y).setScale(orbScale(total)).setVisible(true).setActive(true);
  }

  /** 返回本帧拾取的灵气总量 */
  update(dtSec: number, px: number, py: number, pickupRadius: number, collectRadius: number): number {
    this.playerX = px;
    this.playerY = py;
    let collected = 0;
    const pickupSq = pickupRadius * pickupRadius;
    const collectSq = collectRadius * collectRadius;
    for (const o of this.orbs) {
      if (!o.alive) continue;
      const dx = px - o.x;
      const dy = py - o.y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= collectSq) {
        collected += o.value;
        o.alive = false;
        o.sprite.setVisible(false).setActive(false);
        continue;
      }
      if (!o.magnet && dSq <= pickupSq) o.magnet = true;
      if (o.magnet) {
        const d = Math.sqrt(dSq);
        const step = Math.min(d, MAGNET_SPEED * dtSec);
        o.x += (dx / d) * step;
        o.y += (dy / d) * step;
        o.sprite.setPosition(o.x, o.y);
      }
    }
    return collected;
  }
}
