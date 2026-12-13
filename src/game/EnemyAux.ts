// 敌方辅助表现池：SNKRX 闪烁红色出生标记、敌方弹幕与「危」字红光预警

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import type { EnemyKind } from '../data/types';
import { distanceSq } from '../systems/vec';

interface EnemyBullet {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  readonly visual: Phaser.GameObjects.Arc;
}

export interface TelegraphHandle {
  inUse: boolean;
  readonly rect: Phaser.GameObjects.Rectangle;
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

const MAX_ENEMY_BULLETS = 90;
const MAX_SPAWN_MARKERS = 30;
const SPAWN_MARKER_MS = 450;

export class EnemyAux {
  private readonly bullets: EnemyBullet[] = [];
  private readonly telegraphs: TelegraphHandle[] = [];
  private readonly markers: SpawnMarkerSlot[] = [];

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < MAX_ENEMY_BULLETS; i++) {
      const visual = scene.add
        .circle(0, 0, 7, 0xd946ef, 0.95)
        .setStrokeStyle(2, 0xfef08a, 1)
        .setDepth(DEPTH.enemyBullets)
        .setVisible(false);
      this.bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 7, damage: 10, visual });
    }

    for (let i = 0; i < LIMITS.maxTelegraphs; i++) {
      const rect = scene.add
        .rectangle(0, 0, 200, 44, 0xef4444, 0.24)
        .setStrokeStyle(2, 0xf87171, 0.95)
        .setDepth(DEPTH.telegraphs)
        .setVisible(false);
      const text = scene.add
        .text(0, 0, '危', {
          fontSize: '22px',
          color: '#fecaca',
          backgroundColor: '#7f1d1d',
          fontStyle: 'bold',
          padding: { x: 4, y: 1 },
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.telegraphs + 1)
        .setVisible(false);
      this.telegraphs.push({ inUse: false, rect, text });
    }

    for (let i = 0; i < MAX_SPAWN_MARKERS; i++) {
      const barA = scene.add
        .rectangle(0, 0, 22, 4, 0xef4444, 0.95)
        .setRotation(Math.PI / 4)
        .setDepth(DEPTH.domainGround + 2)
        .setVisible(false);
      const barB = scene.add
        .rectangle(0, 0, 22, 4, 0xef4444, 0.95)
        .setRotation(-Math.PI / 4)
        .setDepth(DEPTH.domainGround + 2)
        .setVisible(false);
      this.markers.push({
        active: false,
        kind: 'grunt',
        hpMultiplier: 1,
        x: 0,
        y: 0,
        timerMs: 0,
        blinkMs: 0,
        visibleToggle: true,
        barA,
        barB,
      });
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
    slot.active = true;
    slot.kind = kind;
    slot.hpMultiplier = hpMultiplier;
    slot.x = x;
    slot.y = y;
    slot.timerMs = SPAWN_MARKER_MS;
    slot.blinkMs = 0;
    slot.visibleToggle = true;
    slot.barA.setPosition(x, y).setScale(1.2).setVisible(true);
    slot.barB.setPosition(x, y).setScale(1.2).setVisible(true);
    return true;
  }

  stepSpawnMarkers(dtMs: number): ReadySpawn[] {
    const ready: ReadySpawn[] = [];
    for (const m of this.markers) {
      if (!m.active) continue;
      m.timerMs -= dtMs;
      m.blinkMs += dtMs;
      if (m.blinkMs >= 90) {
        m.blinkMs = 0;
        m.visibleToggle = !m.visibleToggle;
        m.barA.setVisible(m.visibleToggle);
        m.barB.setVisible(m.visibleToggle);
      }
      const scale = 0.8 + (m.timerMs / SPAWN_MARKER_MS) * 0.45;
      m.barA.setScale(scale);
      m.barB.setScale(scale);
      if (m.timerMs <= 0) {
        m.active = false;
        m.barA.setVisible(false);
        m.barB.setVisible(false);
        ready.push({ kind: m.kind, hpMultiplier: m.hpMultiplier, x: m.x, y: m.y });
      }
    }
    return ready;
  }

  spawnBullet(x: number, y: number, dirX: number, dirY: number, speed: number, radius: number, damage: number): void {
    const slot = this.bullets.find((b) => !b.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = dirX * speed;
    slot.vy = dirY * speed;
    slot.radius = radius;
    slot.damage = damage;
    slot.visual.setPosition(x, y).setRadius(radius).setVisible(true);
  }

  updateBullets(dt: number, px: number, py: number, playerRadius: number): number {
    let bulletDamage = 0;
    for (const b of this.bullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < ARENA.left || b.x > ARENA.right || b.y < ARENA.top || b.y > ARENA.bottom) {
        b.active = false;
        b.visual.setVisible(false);
        continue;
      }
      b.visual.setPosition(b.x, b.y);
      const hitR = b.radius + playerRadius;
      if (distanceSq(b.x, b.y, px, py) <= hitR * hitR) {
        bulletDamage += b.damage;
        b.active = false;
        b.visual.setVisible(false);
      }
    }
    return bulletDamage;
  }

  acquireTelegraph(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    length: number,
    width: number,
    ownerRadius: number,
  ): TelegraphHandle | null {
    const t = this.telegraphs.find((item) => !item.inUse);
    if (!t) return null;
    t.inUse = true;
    t.rect
      .setPosition(x + dirX * (length / 2), y + dirY * (length / 2))
      .setSize(length, width)
      .setRotation(Math.atan2(dirY, dirX))
      .setVisible(true);
    t.text.setPosition(x, y - ownerRadius - 22).setVisible(true);
    return t;
  }

  releaseTelegraph(handle: TelegraphHandle | null): void {
    if (!handle) return;
    handle.inUse = false;
    handle.rect.setVisible(false);
    handle.text.setVisible(false);
  }

  clearAll(): void {
    for (const b of this.bullets) {
      b.active = false;
      b.visual.setVisible(false);
    }
    for (const t of this.telegraphs) this.releaseTelegraph(t);
    for (const m of this.markers) {
      m.active = false;
      m.barA.setVisible(false);
      m.barB.setVisible(false);
    }
  }
}
