// 敌方辅助表现池：出生标记、120 发敌方弹幕（含吞弹/扇形找角/减速）与纯红 #FF1E3C「危」字预警

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import type { EnemyKind } from '../data/types';
import { inSector } from '../systems/geometry';
import { distanceSq } from '../systems/vec';

export interface EnemyBullet {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  slowMs: number;
  slowFactor: number;
  readonly visual: Phaser.GameObjects.Arc;
}

export interface ReflectedBulletSeed {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

export interface TelegraphHandle {
  inUse: boolean;
  originX: number;
  originY: number;
  readonly isCircle: boolean;
  readonly rect: Phaser.GameObjects.Rectangle;
  readonly circle: Phaser.GameObjects.Arc;
  readonly text: Phaser.GameObjects.Text;
}

export interface ReadySpawn {
  readonly kind: EnemyKind;
  readonly hpMultiplier: number;
  readonly x: number;
  readonly y: number;
}

interface SpawnMarkerSlot {
  active: boolean;
  kind: EnemyKind;
  hpMultiplier: number;
  x: number;
  y: number;
  timerMs: number;
  blinkMs: number;
  visibleToggle: boolean;
  readonly barA: Phaser.GameObjects.Rectangle;
  readonly barB: Phaser.GameObjects.Rectangle;
}

const MAX_SPAWN_MARKERS = 30;
const SPAWN_MARKER_MS = 600;

export class EnemyAux {
  private readonly bullets: EnemyBullet[] = [];
  private readonly telegraphs: TelegraphHandle[] = [];
  private readonly markers: SpawnMarkerSlot[] = [];
  private readonly beamGfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.beamGfx = scene.add.graphics().setDepth(DEPTH.enemyBullets).setVisible(false);
    for (let i = 0; i < LIMITS.maxEnemyBullets; i++) {
      const visual = scene.add
        .circle(0, 0, 7, 0xff1e56, 1)
        .setStrokeStyle(2.5, 0xffffff, 1)
        .setDepth(DEPTH.enemyBullets)
        .setVisible(false);
      this.bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 7, damage: 10, slowMs: 0, slowFactor: 1, visual });
    }

    for (let i = 0; i < LIMITS.maxTelegraphs; i++) {
      const rect = scene.add.rectangle(0, 0, 200, 44, 0xff1e3c, 0.24).setStrokeStyle(2, 0xff1e3c, 0.95).setDepth(DEPTH.telegraphs).setVisible(false);
      const circle = scene.add.circle(0, 0, 32, 0xff1e3c, 0.22).setStrokeStyle(2.5, 0xff1e3c, 0.95).setDepth(DEPTH.telegraphs).setVisible(false);
      const text = scene.add
        .text(0, 0, '危', { fontSize: '20px', color: '#ffffff', backgroundColor: '#b91c1c', fontStyle: 'bold', padding: { x: 4, y: 1 } })
        .setOrigin(0.5)
        .setDepth(DEPTH.telegraphs + 1)
        .setVisible(false);
      this.telegraphs.push({ inUse: false, originX: 0, originY: 0, isCircle: false, rect, circle, text });
    }

    for (let i = 0; i < MAX_SPAWN_MARKERS; i++) {
      const barA = scene.add.rectangle(0, 0, 22, 4, 0xff1e3c, 0.95).setRotation(Math.PI / 4).setDepth(DEPTH.domainGround + 2).setVisible(false);
      const barB = scene.add.rectangle(0, 0, 22, 4, 0xff1e3c, 0.95).setRotation(-Math.PI / 4).setDepth(DEPTH.domainGround + 2).setVisible(false);
      this.markers.push({ active: false, kind: 'grunt', hpMultiplier: 1, x: 0, y: 0, timerMs: 0, blinkMs: 0, visibleToggle: true, barA, barB });
    }
  }

  get pendingSpawns(): number {
    let n = 0;
    for (const m of this.markers) if (m.active) n++;
    return n;
  }

  queueSpawn(kind: EnemyKind, hpMultiplier: number, x: number, y: number): boolean {
    const slot = this.markers.find((m) => !m.active);
    if (!slot) return false;
    slot.active = true; slot.kind = kind; slot.hpMultiplier = hpMultiplier; slot.x = x; slot.y = y;
    slot.timerMs = SPAWN_MARKER_MS; slot.blinkMs = 0; slot.visibleToggle = true;
    slot.barA.setPosition(x, y).setScale(1.2).setVisible(true);
    slot.barB.setPosition(x, y).setScale(1.2).setVisible(true);
    return true;
  }

  stepSpawnMarkers(dtMs: number): ReadySpawn[] {
    const ready: ReadySpawn[] = [];
    for (const m of this.markers) {
      if (!m.active) continue;
      m.timerMs -= dtMs; m.blinkMs += dtMs;
      if (m.blinkMs >= 90) {
        m.blinkMs = 0; m.visibleToggle = !m.visibleToggle;
        m.barA.setVisible(m.visibleToggle); m.barB.setVisible(m.visibleToggle);
      }
      const scale = 0.8 + (m.timerMs / SPAWN_MARKER_MS) * 0.45;
      m.barA.setScale(scale); m.barB.setScale(scale);
      if (m.timerMs <= 0) {
        m.active = false; m.barA.setVisible(false); m.barB.setVisible(false);
        ready.push({ kind: m.kind, hpMultiplier: m.hpMultiplier, x: m.x, y: m.y });
      }
    }
    return ready;
  }

  spawnBullet(x: number, y: number, dirX: number, dirY: number, speed: number, radius: number, damage: number): void {
    const slot = this.bullets.find((b) => !b.active);
    if (!slot) return;
    slot.active = true; slot.x = x; slot.y = y; slot.vx = dirX * speed; slot.vy = dirY * speed;
    slot.radius = radius; slot.damage = damage; slot.slowMs = 0; slot.slowFactor = 1;
    slot.visual.setPosition(x, y).setRadius(radius).setFillStyle(0xff1e56, 1).setVisible(true);
  }

  clearBulletsInRadius(cx: number, cy: number, radius: number): number {
    let count = 0;
    for (const b of this.bullets) {
      if (!b.active) continue;
      const hitR = radius + b.radius;
      if (distanceSq(cx, cy, b.x, b.y) <= hitR * hitR) {
        b.active = false; b.visual.setVisible(false); count++;
      }
    }
    return count;
  }

  clearBulletsInSector(px: number, py: number, angle: number, arcRad: number, range: number, reflectedOut?: ReflectedBulletSeed[]): number {
    let count = 0;
    for (const b of this.bullets) {
      if (!b.active || !inSector(px, py, angle, arcRad, range, b.x, b.y, b.radius)) continue;
      if (reflectedOut) reflectedOut.push({ x: b.x, y: b.y, vx: -b.vx * 1.85, vy: -b.vy * 1.85 });
      b.active = false; b.visual.setVisible(false); count++;
    }
    return count;
  }

  /** S11: 查找扇区内敌弹最密集朝向 */
  findDensestBulletAngle(px: number, py: number, range: number, arcRad: number): number | null {
    const r2 = range * range;
    const active: { ang: number }[] = [];
    for (const b of this.bullets) {
      if (!b.active || distanceSq(px, py, b.x, b.y) > r2) continue;
      active.push({ ang: Math.atan2(b.y - py, b.x - px) });
    }
    if (active.length === 0) return null;
    let bestAng = active[0].ang;
    let bestCount = -1;
    const half = arcRad / 2;
    for (const cand of active) {
      let c = 0;
      for (const other of active) {
        const diff = Math.abs(Math.atan2(Math.sin(other.ang - cand.ang), Math.cos(other.ang - cand.ang)));
        if (diff <= half) c++;
      }
      if (c > bestCount) { bestCount = c; bestAng = cand.ang; }
    }
    return bestAng;
  }

  consumeFirstBulletInRadius(cx: number, cy: number, radius: number): boolean {
    for (const b of this.bullets) {
      if (!b.active) continue;
      const hitR = radius + b.radius;
      if (distanceSq(cx, cy, b.x, b.y) <= hitR * hitR) {
        b.active = false; b.visual.setVisible(false);
        return true;
      }
    }
    return false;
  }

  slowBulletsInRadius(cx: number, cy: number, radius: number, factor: number, ms: number): void {
    for (const b of this.bullets) {
      if (!b.active) continue;
      const hitR = radius + b.radius;
      if (distanceSq(cx, cy, b.x, b.y) <= hitR * hitR) {
        b.slowFactor = Math.min(b.slowFactor, factor);
        b.slowMs = Math.max(b.slowMs, ms);
      }
    }
  }

  findNearestBullet(px: number, py: number, maxRange: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestD2 = maxRange * maxRange;
    for (const b of this.bullets) {
      if (!b.active) continue;
      const d2 = distanceSq(px, py, b.x, b.y);
      if (d2 <= bestD2) { bestD2 = d2; best = { x: b.x, y: b.y }; }
    }
    return best;
  }

  updateBullets(dtMs: number, dt: number, px: number, py: number, playerRadius: number): number {
    let bulletDamage = 0;
    for (const b of this.bullets) {
      if (!b.active) continue;
      let speedMul = 1;
      if (b.slowMs > 0) {
        b.slowMs = Math.max(0, b.slowMs - dtMs);
        speedMul = b.slowFactor;
        b.visual.setFillStyle(0x38bdf8, 0.95);
        if (b.slowMs <= 0) b.slowFactor = 1;
      } else {
        b.visual.setFillStyle(0xff1e56, 1);
      }
      b.x += b.vx * speedMul * dt;
      b.y += b.vy * speedMul * dt;
      if (b.x < ARENA.left || b.x > ARENA.right || b.y < ARENA.top || b.y > ARENA.bottom) {
        b.active = false; b.visual.setVisible(false); continue;
      }
      b.visual.setPosition(b.x, b.y);
      const hitR = b.radius + playerRadius;
      if (distanceSq(b.x, b.y, px, py) <= hitR * hitR) {
        bulletDamage += b.damage;
        b.active = false; b.visual.setVisible(false);
      }
    }
    return bulletDamage;
  }

  acquireTelegraph(x: number, y: number, dirX: number, dirY: number, length: number, width: number, ownerRadius: number): TelegraphHandle | null {
    const t = this.telegraphs.find((item) => !item.inUse);
    if (!t) return null;
    t.inUse = true;
    t.originX = x;
    t.originY = y;
    t.rect.setPosition(x + dirX * (length / 2), y + dirY * (length / 2)).setSize(length, width).setRotation(Math.atan2(dirY, dirX)).setVisible(true);
    t.circle.setVisible(false);
    t.text.setPosition(x, y - ownerRadius - 22).setVisible(true);
    return t;
  }

  acquireCircleTelegraph(x: number, y: number, radius: number): TelegraphHandle | null {
    const t = this.telegraphs.find((item) => !item.inUse);
    if (!t) return null;
    t.inUse = true;
    t.originX = x;
    t.originY = y;
    t.rect.setVisible(false);
    t.circle.setPosition(x, y).setRadius(radius).setVisible(true);
    t.text.setPosition(x, y - radius - 16).setVisible(true);
    return t;
  }

  getActiveTelegraphOrigins(out: { x: number; y: number }[]): { x: number; y: number }[] {
    out.length = 0;
    for (const t of this.telegraphs) {
      if (t.inUse) out.push({ x: t.originX, y: t.originY });
    }
    return out;
  }

  releaseTelegraph(handle: TelegraphHandle | null): void {
    if (!handle) return;
    handle.inUse = false;
    handle.rect.setVisible(false);
    handle.circle.setVisible(false);
    handle.text.setVisible(false);
  }

  get activeBulletCount(): number {
    let n = 0;
    for (const b of this.bullets) if (b.active) n++;
    return n;
  }

  clearAllBullets(): number {
    let cleared = 0;
    for (const b of this.bullets) {
      if (!b.active) continue;
      b.active = false;
      b.slowMs = 0;
      b.slowFactor = 1;
      b.visual.setVisible(false);
      cleared += 1;
    }
    return cleared;
  }

  drawBossBeam(x: number, y: number, angle: number, length: number, width: number): void {
    const ex = x + Math.cos(angle) * length;
    const ey = y + Math.sin(angle) * length;
    this.beamGfx.clear().setVisible(true);
    this.beamGfx.lineStyle(width, 0xff1e3c, 0.34).lineBetween(x, y, ex, ey);
    this.beamGfx.lineStyle(width * 0.45, 0xfb7185, 0.72).lineBetween(x, y, ex, ey);
    this.beamGfx.lineStyle(Math.max(4, width * 0.18), 0xfff0c2, 0.96).lineBetween(x, y, ex, ey);
    this.beamGfx.fillStyle(0xfff0c2, 0.95).fillCircle(x, y, width * 0.36);
  }

  clearBossBeam(): void {
    this.beamGfx.clear().setVisible(false);
  }

  clearAll(): void {
    this.clearBossBeam();
    for (const b of this.bullets) { b.active = false; b.slowMs = 0; b.slowFactor = 1; b.visual.setVisible(false); }
    for (const t of this.telegraphs) this.releaseTelegraph(t);
    for (const m of this.markers) { m.active = false; m.barA.setVisible(false); m.barB.setVisible(false); }
  }
}
