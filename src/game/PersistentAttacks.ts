// 持续与地形类功法系统：剑雨诀 / 罡气环 / 八卦阵 / 剑林挡弹 / 灵露 / 雷火区域与激光连线

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { clampToArena } from '../systems/arena';
import { applySlow } from '../systems/enemyStatus';
import { distanceSq } from '../systems/vec';
import type { EnemyManager } from './EnemyManager';
import { DUMMY_CAST_TOKEN, type CastToken, type HitEnemyFn, type RingVfxFn } from './AttackTypes';
import type { PlayPixelVfxFn } from './PixelVfxManager';

interface SwordDrop {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  damage: number;
  knockback: number;
  delayLeftMs: number;
  totalDelayMs: number;
  spawnForest: boolean;
  token: CastToken;
  readonly outer: Phaser.GameObjects.Arc;
  readonly fill: Phaser.GameObjects.Arc;
}

interface QiRingPulse {
  active: boolean;
  x: number;
  y: number;
  curRadius: number;
  maxRadius: number;
  speed: number;
  returning: boolean;
  damage: number;
  knockback: number;
  leaveRim: boolean;
  twoStage: boolean;
  token: CastToken;
  readonly hitIds: Set<number>;
  readonly visual: Phaser.GameObjects.Arc;
}

interface ActiveArrayZone {
  active: boolean;
  kind: 'bagua' | 'damage_pool';
  x: number;
  y: number;
  radius: number;
  damage: number;
  knockback: number;
  lifeMs: number;
  tickTimerMs: number;
  tickIntervalMs: number;
  slowFactor: number;
  clearBullets: boolean;
  followPlayer: boolean;
  token: CastToken;
  readonly ring: Phaser.GameObjects.Arc;
  readonly rune: Phaser.GameObjects.Rectangle;
}

interface SwordForestPin {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  lifeMs: number;
  readonly blade: Phaser.GameObjects.Rectangle;
  readonly aura: Phaser.GameObjects.Arc;
}

interface SpiritDewDrop {
  active: boolean;
  x: number;
  y: number;
  heal: number;
  overhealToShield: boolean;
  lifeMs: number;
  readonly visual: Phaser.GameObjects.Arc;
}

interface BeamVfx {
  active: boolean;
  lifeMs: number;
  maxLifeMs: number;
  readonly gfx: Phaser.GameObjects.Graphics;
}

export class PersistentAttacks {
  private readonly drops: SwordDrop[] = [];
  private readonly rings: QiRingPulse[] = [];
  private readonly zones: ActiveArrayZone[] = [];
  private readonly forests: SwordForestPin[] = [];
  private readonly dews: SpiritDewDrop[] = [];
  private readonly beams: BeamVfx[] = [];
  private dropCursor = 0;
  private zoneCursor = 0;
  private forestCursor = 0;
  private dewCursor = 0;
  private beamCursor = 0;

  private readonly scenePlayVfx?: PlayPixelVfxFn;

  constructor(scene: Phaser.Scene, playVfx?: PlayPixelVfxFn) {
    this.scenePlayVfx = playVfx;
    for (let i = 0; i < LIMITS.maxDelayedMeteors; i++) {
      const outer = scene.add.circle(0, 0, 68, 0xffffff, 0.08).setStrokeStyle(2, 0xffffff, 0.85).setDepth(DEPTH.domainGround).setVisible(false);
      const fill = scene.add.circle(0, 0, 68, 0xffffff, 0.3).setDepth(DEPTH.domainGround).setVisible(false);
      this.drops.push({ active: false, x: 0, y: 0, radius: 68, damage: 20, knockback: 220, delayLeftMs: 0, totalDelayMs: 260, spawnForest: false, token: DUMMY_CAST_TOKEN, outer, fill });
    }
    for (let i = 0; i < 12; i++) {
      const visual = scene.add.circle(0, 0, 30, 0xffffff, 0.1).setStrokeStyle(4, 0xffffff, 0.9).setDepth(DEPTH.playerVfx).setVisible(false);
      this.rings.push({ active: false, x: 0, y: 0, curRadius: 24, maxRadius: 155, speed: 560, returning: false, damage: 20, knockback: 420, leaveRim: false, twoStage: false, token: DUMMY_CAST_TOKEN, hitIds: new Set(), visual });
    }
    for (let i = 0; i < LIMITS.maxZones + LIMITS.maxFireZones; i++) {
      const ring = scene.add.circle(0, 0, 90, 0xffffff, 0.14).setStrokeStyle(2.5, 0xffffff, 0.8).setDepth(DEPTH.domainGround).setVisible(false);
      const rune = scene.add.rectangle(0, 0, 90, 90, 0xffffff, 0.06).setStrokeStyle(2, 0xffffff, 0.55).setDepth(DEPTH.domainGround).setVisible(false);
      this.zones.push({ active: false, kind: 'bagua', x: 0, y: 0, radius: 90, damage: 10, knockback: 80, lifeMs: 0, tickTimerMs: 0, tickIntervalMs: 450, slowFactor: 0.5, clearBullets: false, followPlayer: false, token: DUMMY_CAST_TOKEN, ring, rune });
    }
    for (let i = 0; i < LIMITS.maxSwordForests; i++) {
      const aura = scene.add.circle(0, 0, 44, 0xffffff, 0.08).setStrokeStyle(1.5, 0xffffff, 0.55).setDepth(DEPTH.domainGround).setVisible(false);
      const blade = scene.add.rectangle(0, 0, 6, 26, 0xfef08a, 0.95).setStrokeStyle(1, 0xffffff, 0.9).setDepth(DEPTH.playerVfx).setVisible(false);
      this.forests.push({ active: false, x: 0, y: 0, radius: 44, lifeMs: 0, blade, aura });
    }
    for (let i = 0; i < LIMITS.maxSpiritDews; i++) {
      const visual = scene.add.circle(0, 0, 8, 0x34d399, 0.95).setStrokeStyle(2, 0xecfdf5, 1).setDepth(DEPTH.orbs + 1).setVisible(false);
      this.dews.push({ active: false, x: 0, y: 0, heal: 5, overhealToShield: false, lifeMs: 0, visual });
    }
    for (let i = 0; i < LIMITS.maxChainArcs; i++) {
      const gfx = scene.add.graphics().setDepth(DEPTH.playerVfx).setVisible(false);
      this.beams.push({ active: false, lifeMs: 0, maxLifeMs: 200, gfx });
    }
  }

  spawnSwordDrop(x: number, y: number, radius: number, damage: number, knockback: number, delayMs: number, spawnForest: boolean, token: CastToken): void {
    const d = this.drops[this.dropCursor];
    this.dropCursor = (this.dropCursor + 1) % this.drops.length;
    const c = clampToArena(x, y, 24, ARENA);
    d.active = true; d.x = c.x; d.y = c.y; d.radius = radius; d.damage = damage; d.knockback = knockback;
    d.delayLeftMs = delayMs; d.totalDelayMs = delayMs; d.spawnForest = spawnForest; d.token = token;
    d.outer.setPosition(c.x, c.y).setRadius(radius).setStrokeStyle(2, token.colorHex, 0.9).setVisible(true);
    d.fill.setPosition(c.x, c.y).setRadius(radius).setFillStyle(token.colorHex, 0.3).setScale(0.15).setVisible(true);
  }

  spawnQiRing(px: number, py: number, maxRadius: number, damage: number, knockback: number, leaveRim: boolean, twoStage: boolean, token: CastToken): void {
    const slot = this.rings.find((r) => !r.active) ?? this.rings[0];
    slot.active = true; slot.x = px; slot.y = py; slot.curRadius = 24; slot.maxRadius = maxRadius;
    slot.speed = maxRadius * 3.4; slot.returning = false; slot.damage = damage; slot.knockback = knockback;
    slot.leaveRim = leaveRim; slot.twoStage = twoStage; slot.token = token; slot.hitIds.clear();
    slot.visual.setPosition(px, py).setRadius(24).setFillStyle(token.colorHex, 0.14).setStrokeStyle(4, token.colorHex, 0.95).setVisible(true);
  }

  spawnBagua(px: number, py: number, radius: number, damage: number, knockback: number, durMs: number, tickMs: number, slowFactor: number, clearBullets: boolean, followPlayer: boolean, token: CastToken): void {
    this.scenePlayVfx?.('rune_circle', px, py, { tint: token.colorHex, scale: Math.max(0.75, radius / 112) });
    this.allocZone('bagua', px, py, radius, damage, knockback, durMs, tickMs, slowFactor, clearBullets, followPlayer, token);
  }

  spawnDamagePool(x: number, y: number, radius: number, damage: number, durMs: number, tickMs: number, token: CastToken): void {
    this.allocZone('damage_pool', x, y, radius, damage, 40, durMs, tickMs, 1, false, false, token);
  }

  spawnSpiritDew(x: number, y: number, heal: number, overhealToShield: boolean): void {
    const d = this.dews[this.dewCursor];
    this.dewCursor = (this.dewCursor + 1) % this.dews.length;
    const c = clampToArena(x, y, 16, ARENA);
    d.active = true; d.x = c.x; d.y = c.y; d.heal = heal; d.overhealToShield = overhealToShield; d.lifeMs = 12_000;
    d.visual.setPosition(c.x, c.y).setVisible(true);
  }

  drawPolylineBeam(points: readonly { x: number; y: number }[], colorHex: number, lineWidth = 5, durMs = 200): void {
    if (points.length < 2) return;
    const b = this.beams[this.beamCursor];
    this.beamCursor = (this.beamCursor + 1) % this.beams.length;
    b.active = true; b.lifeMs = durMs; b.maxLifeMs = durMs;
    b.gfx.clear().setAlpha(1).setVisible(true);
    b.gfx.lineStyle(lineWidth, colorHex, 0.85);
    b.gfx.beginPath();
    b.gfx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) b.gfx.lineTo(points[i].x, points[i].y);
    b.gfx.strokePath();
    b.gfx.lineStyle(2, 0xffffff, 0.95);
    b.gfx.strokePath();
  }

  update(
    dtMs: number,
    dt: number,
    px: number,
    py: number,
    pickupRadius: number,
    enemies: EnemyManager,
    hitEnemy: HitEnemyFn,
    spawnRingVfx: RingVfxFn,
    onDewPickup: (heal: number, overhealToShield: boolean) => void,
    onBulletCleared: (x: number, y: number) => void,
  ): void {
    this.stepDrops(dtMs, enemies, hitEnemy, spawnRingVfx);
    this.stepRings(dt, enemies, hitEnemy);
    this.stepZones(dtMs, dt, px, py, enemies, hitEnemy, onBulletCleared);
    this.stepForests(dtMs, enemies, onBulletCleared);
    this.stepDews(dtMs, dt, px, py, pickupRadius, onDewPickup);
    for (const b of this.beams) {
      if (!b.active) continue;
      b.lifeMs -= dtMs;
      if (b.lifeMs <= 0) { b.active = false; b.gfx.clear().setVisible(false); continue; }
      b.gfx.setAlpha(b.lifeMs / b.maxLifeMs);
    }
  }

  clearAll(): void {
    for (const d of this.drops) { d.active = false; d.outer.setVisible(false); d.fill.setVisible(false); }
    for (const r of this.rings) { r.active = false; r.hitIds.clear(); r.visual.setVisible(false); }
    for (const z of this.zones) { z.active = false; z.ring.setVisible(false); z.rune.setVisible(false); }
    for (const f of this.forests) { f.active = false; f.blade.setVisible(false); f.aura.setVisible(false); }
    for (const dw of this.dews) { dw.active = false; dw.visual.setVisible(false); }
    for (const b of this.beams) { b.active = false; b.gfx.clear().setVisible(false); }
  }

  private allocZone(kind: 'bagua' | 'damage_pool', x: number, y: number, radius: number, damage: number, knockback: number, durMs: number, tickMs: number, slowFactor: number, clearBullets: boolean, followPlayer: boolean, token: CastToken): void {
    const z = this.zones[this.zoneCursor];
    this.zoneCursor = (this.zoneCursor + 1) % this.zones.length;
    z.active = true; z.kind = kind; z.x = x; z.y = y; z.radius = radius; z.damage = damage; z.knockback = knockback;
    z.lifeMs = durMs; z.tickTimerMs = 0; z.tickIntervalMs = tickMs; z.slowFactor = slowFactor;
    z.clearBullets = clearBullets; z.followPlayer = followPlayer; z.token = token;
    z.ring.setPosition(x, y).setRadius(radius).setFillStyle(token.colorHex, kind === 'bagua' ? 0.11 : 0.2).setStrokeStyle(2.5, token.colorHex, 0.85).setAlpha(1).setVisible(true);
    z.rune.setPosition(x, y).setSize(radius * 1.1, radius * 1.1).setFillStyle(token.colorHex, 0.05).setStrokeStyle(1.8, 0xffffff, 0.5).setAlpha(1).setVisible(kind === 'bagua');
  }

  private stepDrops(dtMs: number, enemies: EnemyManager, hitEnemy: HitEnemyFn, spawnRingVfx: RingVfxFn): void {
    for (const d of this.drops) {
      if (!d.active) continue;
      d.delayLeftMs -= dtMs;
      d.fill.setScale(0.15 + 0.85 * (1 - Math.max(0, d.delayLeftMs) / Math.max(1, d.totalDelayMs)));
      if (d.delayLeftMs > 0) continue;
      d.active = false; d.outer.setVisible(false); d.fill.setVisible(false);
      spawnRingVfx(d.x, d.y, d.radius, d.token.colorHex, 0.3, 0xffffff, 200);
      this.scenePlayVfx?.('star_fall', d.x, d.y, { tint: d.token.colorHex, scale: Math.max(0.7, d.radius / 70) });
      if (d.token.bulletClear) enemies.clearBulletsInRadius(d.x, d.y, d.radius);
      for (const e of enemies.queryCircle(d.x, d.y, d.radius)) {
        hitEnemy(e, d.damage, d.x, d.y, d.knockback, d.token);
      }
      if (d.spawnForest) {
        const f = this.forests[this.forestCursor];
        this.forestCursor = (this.forestCursor + 1) % this.forests.length;
        f.active = true; f.x = d.x; f.y = d.y; f.radius = Math.max(42, d.radius * 0.65); f.lifeMs = 1500;
        f.aura.setPosition(d.x, d.y).setRadius(f.radius).setStrokeStyle(1.5, d.token.colorHex, 0.7).setVisible(true);
        f.blade.setPosition(d.x, d.y).setFillStyle(d.token.colorHex, 0.95).setVisible(true);
      }
    }
  }

  private stepRings(dt: number, enemies: EnemyManager, hitEnemy: HitEnemyFn): void {
    for (const r of this.rings) {
      if (!r.active) continue;
      r.curRadius += (r.returning ? -1 : 1) * r.speed * dt;
      if (r.token.bulletClear) enemies.clearBulletsInRadius(r.x, r.y, r.curRadius);
      for (const e of enemies.queryCircle(r.x, r.y, r.curRadius)) {
        if (!e.active || r.hitIds.has(e.id)) continue;
        r.hitIds.add(e.id);
        hitEnemy(e, r.damage, r.x, r.y, r.knockback, r.token);
      }
      if (!r.returning && r.curRadius >= r.maxRadius) {
        if (r.leaveRim) {
          this.allocZone('damage_pool', r.x, r.y, r.maxRadius, Math.max(4, Math.round(r.damage * 0.4)), 60, 1000, 350, 1, false, false, r.token);
        }
        if (r.twoStage) {
          r.returning = true;
          r.hitIds.clear();
          continue;
        }
        r.active = false; r.hitIds.clear(); r.visual.setVisible(false);
        continue;
      }
      if (r.returning && r.curRadius <= 22) {
        r.active = false; r.hitIds.clear(); r.visual.setVisible(false);
        continue;
      }
      r.visual.setRadius(Math.max(10, r.curRadius));
    }
  }

  private stepZones(dtMs: number, dt: number, px: number, py: number, enemies: EnemyManager, hitEnemy: HitEnemyFn, onBulletCleared: (x: number, y: number) => void): void {
    for (const z of this.zones) {
      if (!z.active) continue;
      z.lifeMs -= dtMs;
      if (z.lifeMs <= 0) { z.active = false; z.ring.setVisible(false); z.rune.setVisible(false); continue; }
      if (z.followPlayer) { z.x = px; z.y = py; z.ring.setPosition(px, py); z.rune.setPosition(px, py); }
      z.rune.rotation += 1.4 * dt;
      const fade = Math.min(1, z.lifeMs / 400);
      z.ring.setAlpha(fade); z.rune.setAlpha(fade);
      if (z.kind === 'bagua') {
        if (z.clearBullets && enemies.clearBulletsInRadius(z.x, z.y, z.radius) > 0) onBulletCleared(z.x, z.y);
        else enemies.slowBulletsInRadius(z.x, z.y, z.radius, z.slowFactor, 260);
      }
      z.tickTimerMs += dtMs;
      if (z.tickTimerMs >= z.tickIntervalMs) {
        z.tickTimerMs -= z.tickIntervalMs;
        for (const e of enemies.queryCircle(z.x, z.y, z.radius)) {
          if (z.kind === 'bagua') applySlow(e.status, z.slowFactor, 550);
          hitEnemy(e, z.damage, z.x, z.y, z.knockback, z.token);
        }
      }
    }
  }

  private stepForests(dtMs: number, enemies: EnemyManager, onBulletCleared: (x: number, y: number) => void): void {
    for (const f of this.forests) {
      if (!f.active) continue;
      f.lifeMs -= dtMs;
      if (f.lifeMs <= 0) { f.active = false; f.blade.setVisible(false); f.aura.setVisible(false); continue; }
      if (enemies.clearBulletsInRadius(f.x, f.y, f.radius) > 0) onBulletCleared(f.x, f.y);
      const fade = Math.min(1, f.lifeMs / 350);
      f.blade.setAlpha(fade); f.aura.setAlpha(fade);
    }
  }

  private stepDews(dtMs: number, dt: number, px: number, py: number, pickupRadius: number, onDewPickup: (heal: number, overhealToShield: boolean) => void): void {
    const pullR2 = pickupRadius * pickupRadius;
    for (const d of this.dews) {
      if (!d.active) continue;
      d.lifeMs -= dtMs;
      if (d.lifeMs <= 0) { d.active = false; d.visual.setVisible(false); continue; }
      const d2 = distanceSq(d.x, d.y, px, py);
      if (d2 <= 24 * 24) {
        d.active = false; d.visual.setVisible(false);
        this.scenePlayVfx?.('collect_burst', d.x, d.y, { tint: 0x34d399 });
        onDewPickup(d.heal, d.overhealToShield);
        continue;
      }
      if (d2 <= pullR2) {
        const dist = Math.sqrt(d2) || 1;
        d.x += ((px - d.x) / dist) * 380 * dt;
        d.y += ((py - d.y) / dist) * 380 * dt;
        d.visual.setPosition(d.x, d.y);
      }
    }
  }
}
