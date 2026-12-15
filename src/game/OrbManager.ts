// 灵珠掉落对象池：掉落时带外弹速度，进入磁吸范围后加速弧线飞向主角

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { clampToArena } from '../systems/arena';
import { decayVelocity } from '../systems/juice';
import { distanceSq } from '../systems/vec';

interface OrbItem {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  magnetized: boolean;
  pullSpeed: number;
  readonly visual: Phaser.GameObjects.Arc;
}

const ORB_COLLECT_RADIUS = 20;

export class OrbManager {
  private readonly pool: OrbItem[] = [];

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < LIMITS.maxOrbs; i++) {
      const visual = scene.add
        .circle(0, 0, 5.5, 0x38bdf8, 0.95)
        .setStrokeStyle(1.5, 0xe0f2fe, 1)
        .setDepth(DEPTH.orbs)
        .setVisible(false);
      this.pool.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        value: 0,
        magnetized: false,
        pullSpeed: 260,
        visual,
      });
    }
  }

  spawn(x: number, y: number, value: number): void {
    if (value <= 0) return;
    const slot = this.pool.find((o) => !o.active);
    if (!slot) {
      const first = this.pool.find((o) => o.active);
      if (first) first.value += value;
      return;
    }
    const angle = Math.random() * Math.PI * 2;
    const popSpeed = 95 + Math.random() * 85;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = Math.cos(angle) * popSpeed;
    slot.vy = Math.sin(angle) * popSpeed;
    slot.value = value;
    slot.magnetized = false;
    slot.pullSpeed = 260;
    slot.visual.setPosition(x, y).setScale(1).setVisible(true);
  }

  /** 更新灵珠外弹与磁吸，返回本帧拾取的总价值 */
  update(dt: number, px: number, py: number, pickupRadius: number): number {
    let gained = 0;
    const pullR2 = pickupRadius * pickupRadius;
    const collectR2 = ORB_COLLECT_RADIUS * ORB_COLLECT_RADIUS;

    for (const orb of this.pool) {
      if (!orb.active) continue;

      if (orb.vx !== 0 || orb.vy !== 0) {
        const clamped = clampToArena(orb.x + orb.vx * dt, orb.y + orb.vy * dt, 6, ARENA);
        orb.x = clamped.x;
        orb.y = clamped.y;
        const decayed = decayVelocity(orb.vx, orb.vy, 9, dt);
        orb.vx = decayed.x;
        orb.vy = decayed.y;
      }

      const d2 = distanceSq(orb.x, orb.y, px, py);
      if (d2 <= collectR2) {
        gained += orb.value;
        this.deactivate(orb);
        continue;
      }

      if (orb.magnetized || d2 <= pullR2) {
        orb.magnetized = true;
        orb.pullSpeed = Math.min(640, orb.pullSpeed + 920 * dt);
        const dist = Math.sqrt(d2);
        const step = Math.min(dist, orb.pullSpeed * dt);
        orb.x += ((px - orb.x) / dist) * step;
        orb.y += ((py - orb.y) / dist) * step;
      }
      orb.visual.setPosition(orb.x, orb.y);
    }
    return gained;
  }

  get activeCount(): number {
    let n = 0;
    for (const orb of this.pool) if (orb.active) n++;
    return n;
  }

  magnetizeAll(speed = 1100): void {
    for (const orb of this.pool) {
      if (!orb.active) continue;
      orb.magnetized = true;
      orb.pullSpeed = Math.max(orb.pullSpeed, speed);
    }
  }

  collectAllOnWaveEnd(): number {
    let total = 0;
    for (const orb of this.pool) {
      if (!orb.active) continue;
      total += orb.value;
      this.deactivate(orb);
    }
    return total;
  }

  clear(): void {
    for (const orb of this.pool) {
      if (orb.active) this.deactivate(orb);
    }
  }

  private deactivate(orb: OrbItem): void {
    orb.active = false;
    orb.value = 0;
    orb.magnetized = false;
    orb.visual.setVisible(false);
  }
}
