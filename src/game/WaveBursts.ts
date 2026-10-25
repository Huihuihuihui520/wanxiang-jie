import type Phaser from 'phaser';
import { LIMITS } from '../config/limits';

interface Burst { x: number; y: number; radius: number; color: number; leftMs: number }
const FADE_MS = 180;

/** 裂地炸裂只用一个 Graphics，超预算替换最旧的表现，判定独立结算。 */
export class WaveBursts {
  private readonly bursts: Burst[] = [];
  private readonly graphics: Phaser.GameObjects.Graphics;
  constructor(scene: Phaser.Scene) { this.graphics = scene.add.graphics().setDepth(21); }

  add(x: number, y: number, radius: number, color: number): void {
    if (this.bursts.length >= LIMITS.maxWaveBursts) this.bursts.shift();
    this.bursts.push({ x, y, radius, color, leftMs: FADE_MS });
  }

  update(dtMs: number): void {
    this.graphics.clear();
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.leftMs -= dtMs;
      if (b.leftMs <= 0) { this.bursts.splice(i, 1); continue; }
      this.graphics.lineStyle(5, b.color, b.leftMs / FADE_MS).strokeCircle(b.x, b.y, b.radius);
    }
  }
}
