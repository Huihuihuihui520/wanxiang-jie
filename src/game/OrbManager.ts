// 灵珠掉落对象池（单货币）：就近吸引拾取，波末自动回收剩余灵珠

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { distanceSq } from '../systems/vec';

interface OrbItem {
  active: boolean;
  x: number;
  y: number;
  value: number;
  visual: Phaser.GameObjects.Arc;
}

const ORB_PULL_SPEED = 460;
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
      this.pool.push({ active: false, x: 0, y: 0, value: 0, visual });
    }
  }

  spawn(x: number, y: number, value: number): void {
    if (value <= 0) return;
    const slot = this.pool.find((o) => !o.active);
    if (!slot) {
      // 池满时把价值合入第一颗活跃灵珠，确保经济不丢失
      const first = this.pool.find((o) => o.active);
      if (first) first.value += value;
      return;
    }
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.value = value;
    slot.visual.setPosition(x, y).setVisible(true);
  }

  /** 更新灵珠吸引并返回本帧拾取的总价值 */
  update(dt: number, px: number, py: number, pickupRadius: number): number {
    let gained = 0;
    const pullR2 = pickupRadius * pickupRadius;
    const collectR2 = ORB_COLLECT_RADIUS * ORB_COLLECT_RADIUS;

    for (const orb of this.pool) {
      if (!orb.active) continue;
      const d2 = distanceSq(orb.x, orb.y, px, py);
      if (d2 <= collectR2) {
        gained += orb.value;
        this.deactivate(orb);
        continue;
      }
      if (d2 <= pullR2) {
        const dist = Math.sqrt(d2);
        const step = Math.min(dist, ORB_PULL_SPEED * dt);
        orb.x += ((px - orb.x) / dist) * step;
        orb.y += ((py - orb.y) / dist) * step;
        orb.visual.setPosition(orb.x, orb.y);
      }
    }
    return gained;
  }

  /** 波次结束时自动收回场上所有剩余灵珠 */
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
    orb.visual.setVisible(false);
  }
}
