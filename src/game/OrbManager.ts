import Phaser from 'phaser';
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

  constructor(scene: Phaser.Scene, capacity: number) {
    for (let i = 0; i < capacity; i++) {
      const sprite = scene.add.image(0, 0, TEX.orb).setVisible(false).setActive(false).setDepth(5);
      this.orbs.push({ sprite, x: 0, y: 0, value: 0, alive: false, magnet: false });
    }
  }

  /** 池已满时，把数值并入一颗现有灵气珠，保证灵气不丢失 */
  drop(x: number, y: number, value: number): void {
    const orb = this.orbs.find((o) => !o.alive);
    if (!orb) {
      const any = this.orbs.find((o) => o.alive);
      if (any) any.value += value;
      return;
    }
    orb.alive = true;
    orb.magnet = false;
    orb.x = x;
    orb.y = y;
    orb.value = value;
    orb.sprite.setPosition(x, y).setVisible(true).setActive(true);
  }

  /** 返回本帧拾取的灵气总量 */
  update(dtSec: number, px: number, py: number, pickupRadius: number, collectRadius: number): number {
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
