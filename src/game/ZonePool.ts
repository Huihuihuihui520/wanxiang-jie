import Phaser from 'phaser';
import { LIMITS } from '../config/limits';
import type { School } from '../data/types';

/** 一块地面区域（瘴气云、毒径段、剑阵、阵图）；由所属攻击行为驱动结算 */
export interface Zone {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  expiresAt: number;
  nextTickAt: number;
  graphics: Phaser.GameObjects.Graphics;
  school?: School;
}

// 全场共用的地面区域对象池（上限 LIMITS.maxZones）；池满时新区域不生成
export class ZonePool {
  private readonly zones: Zone[] = [];

  constructor(scene: Phaser.Scene, capacity: number) {
    for (let i = 0; i < capacity; i++) {
      this.zones.push({
        active: false, x: 0, y: 0, radius: 0, expiresAt: 0, nextTickAt: 0,
        graphics: scene.add.graphics().setDepth(5).setVisible(false),
      });
    }
  }

  get activeCount(): number {
    return this.zones.reduce((n, z) => n + (z.active ? 1 : 0), 0);
  }

  acquire(): Zone | null {
    const zone = this.zones.find((z) => !z.active);
    if (!zone) return null;
    zone.active = true;
    return zone;
  }

  release(zone: Zone): void {
    zone.active = false;
    zone.school = undefined;
    zone.graphics.clear().setVisible(false);
  }

  isPointInZone(x: number, y: number, school?: School): boolean {
    return this.zones.some((z) => z.active && (!school || z.school === school) && Math.hypot(z.x - x, z.y - y) <= z.radius);
  }

  destroy(): void {
    for (const z of this.zones) z.graphics.destroy();
    this.zones.length = 0;
  }
}

const pools = new WeakMap<Phaser.Scene, ZonePool>();

/** 每个场景一个区域池；场景关闭（含重开）时销毁 */
export function zonePoolOf(scene: Phaser.Scene): ZonePool {
  let pool = pools.get(scene);
  if (!pool) {
    const created = new ZonePool(scene, LIMITS.maxZones);
    pools.set(scene, created);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      created.destroy();
      pools.delete(scene);
    });
    pool = created;
  }
  return pool;
}
