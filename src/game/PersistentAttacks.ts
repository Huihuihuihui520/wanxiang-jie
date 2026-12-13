// 持续类与连锁类法宝系统：护身剑环 / 八卦阵法 / 延迟陨星 / 连环电弧

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import type { ArtifactDef } from '../data/types';
import { findBounceTarget, findNearest } from '../systems/targeting';
import type { EnemyInstance, EnemyManager } from './EnemyManager';
import { DUMMY_CAST_TOKEN, type CastToken, type HitEnemyFn, type RingVfxFn } from './AttackTypes';

interface OrbitBlade {
  active: boolean;
  angle: number;
  orbitRadius: number;
  hitRadius: number;
  damage: number;
  knockback: number;
  lifeMs: number;
  tickIntervalMs: number;
  token: CastToken;
  readonly cooldowns: Map<number, number>;
  readonly visual: Phaser.GameObjects.Arc;
}

interface ActiveZone {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  damage: number;
  knockback: number;
  lifeMs: number;
  maxLifeMs: number;
  tickTimerMs: number;
  tickIntervalMs: number;
  token: CastToken;
  readonly ring: Phaser.GameObjects.Arc;
  readonly rune: Phaser.GameObjects.Rectangle;
}

interface DelayedMeteor {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  damage: number;
  knockback: number;
  delayLeftMs: number;
  totalDelayMs: number;
  token: CastToken;
  readonly outer: Phaser.GameObjects.Arc;
  readonly fill: Phaser.GameObjects.Arc;
}

interface ChainArcVfx {
  active: boolean;
  lifeMs: number;
  maxLifeMs: number;
  readonly gfx: Phaser.GameObjects.Graphics;
}

export class PersistentAttacks {
  private readonly blades: OrbitBlade[] = [];
  private readonly zones: ActiveZone[] = [];
  private readonly meteors: DelayedMeteor[] = [];
  private readonly arcs: ChainArcVfx[] = [];
  private bladeCursor = 0;
  private zoneCursor = 0;
  private meteorCursor = 0;
  private arcCursor = 0;

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < LIMITS.maxOrbitBlades; i++) {
      const visual = scene.add
        .circle(0, 0, 10, 0xf5d061, 1)
        .setStrokeStyle(1.5, 0xffffff, 0.95)
        .setDepth(DEPTH.playerVfx + 1)
        .setVisible(false);
      this.blades.push({
        active: false,
        angle: 0,
        orbitRadius: 72,
        hitRadius: 11,
        damage: 12,
        knockback: 140,
        lifeMs: 0,
        tickIntervalMs: 360,
        token: DUMMY_CAST_TOKEN,
        cooldowns: new Map(),
        visual,
      });
    }

    for (let i = 0; i < LIMITS.maxZones; i++) {
      const ring = scene.add.circle(0, 0, 80, 0xffffff, 0.14).setStrokeStyle(2.5, 0xffffff, 0.75).setDepth(DEPTH.domainGround).setVisible(false);
      const rune = scene.add.rectangle(0, 0, 80, 80, 0xffffff, 0.08).setStrokeStyle(2, 0xffffff, 0.6).setDepth(DEPTH.domainGround).setVisible(false);
      this.zones.push({
        active: false,
        x: 0,
        y: 0,
        radius: 80,
        damage: 10,
        knockback: 80,
        lifeMs: 0,
        maxLifeMs: 2800,
        tickTimerMs: 0,
        tickIntervalMs: 450,
        token: DUMMY_CAST_TOKEN,
        ring,
        rune,
      });
    }

    for (let i = 0; i < LIMITS.maxDelayedMeteors; i++) {
      const outer = scene.add.circle(0, 0, 100, 0xffffff, 0.06).setStrokeStyle(2.5, 0xffffff, 0.85).setDepth(DEPTH.domainGround).setVisible(false);
      const fill = scene.add.circle(0, 0, 100, 0xffffff, 0.28).setDepth(DEPTH.domainGround).setVisible(false);
      this.meteors.push({
        active: false,
        x: 0,
        y: 0,
        radius: 100,
        damage: 40,
        knockback: 450,
        delayLeftMs: 0,
        totalDelayMs: 360,
        token: DUMMY_CAST_TOKEN,
        outer,
        fill,
      });
    }

    for (let i = 0; i < LIMITS.maxChainArcs; i++) {
      const gfx = scene.add.graphics().setDepth(DEPTH.playerVfx).setVisible(false);
      this.arcs.push({ active: false, lifeMs: 0, maxLifeMs: 180, gfx });
    }
  }

  spawnOrbit(def: ArtifactDef, damage: number, areaMul: number, token: CastToken): void {
    const count = def.orbitCount ?? 3;
    const orbitR = (def.orbitRadius ?? 76) * Math.min(1.45, areaMul);
    const hitR = def.arcOrRadius * Math.min(1.5, areaMul);
    const dur = def.durationMs ?? 2600;
    const interval = def.tickIntervalMs ?? 380;
    for (let i = 0; i < count; i++) {
      const b = this.blades[this.bladeCursor];
      this.bladeCursor = (this.bladeCursor + 1) % this.blades.length;
      b.active = true;
      b.angle = (Math.PI * 2 * i) / count;
      b.orbitRadius = orbitR;
      b.hitRadius = hitR;
      b.damage = damage;
      b.knockback = def.knockback;
      b.lifeMs = dur;
      b.tickIntervalMs = interval;
      b.token = token;
      b.cooldowns.clear();
      b.visual.setRadius(hitR).setScale(2.1, 0.62).setFillStyle(token.colorHex, 1).setVisible(true);
    }
  }

  spawnZone(
    def: ArtifactDef,
    px: number,
    py: number,
    damage: number,
    areaMul: number,
    token: CastToken,
    enemies: EnemyManager,
    hitEnemy: HitEnemyFn,
  ): void {
    const nearest = findNearest(px, py, enemies.active, def.range);
    const zx = nearest ? nearest.x : px + 90;
    const zy = nearest ? nearest.y : py;
    const radius = def.arcOrRadius * areaMul;
    const dur = def.durationMs ?? 2800;
    const z = this.zones[this.zoneCursor];
    this.zoneCursor = (this.zoneCursor + 1) % this.zones.length;
    z.active = true;
    z.x = zx;
    z.y = zy;
    z.radius = radius;
    z.damage = damage;
    z.knockback = def.knockback;
    z.lifeMs = dur;
    z.maxLifeMs = dur;
    z.tickIntervalMs = def.tickIntervalMs ?? 450;
    z.tickTimerMs = 0;
    z.token = token;
    z.ring.setPosition(zx, zy).setRadius(radius).setFillStyle(token.colorHex, 0.14).setStrokeStyle(2.5, token.colorHex, 0.85).setAlpha(1).setVisible(true);
    const side = radius * 1.15;
    z.rune.setPosition(zx, zy).setSize(side, side).setFillStyle(token.colorHex, 0.08).setStrokeStyle(2, 0xffffff, 0.55).setAlpha(1).setVisible(true);
    this.pulseZone(z, enemies, hitEnemy);
  }

  spawnMeteor(
    def: ArtifactDef,
    px: number,
    py: number,
    damage: number,
    areaMul: number,
    token: CastToken,
    enemies: EnemyManager,
  ): void {
    const nearest = findNearest(px, py, enemies.active, def.range);
    const mx = nearest ? nearest.x : px + 100;
    const my = nearest ? nearest.y : py;
    const radius = def.arcOrRadius * areaMul;
    const delay = def.delayMs ?? 360;
    const m = this.meteors[this.meteorCursor];
    this.meteorCursor = (this.meteorCursor + 1) % this.meteors.length;
    m.active = true;
    m.x = mx;
    m.y = my;
    m.radius = radius;
    m.damage = damage;
    m.knockback = def.knockback;
    m.delayLeftMs = delay;
    m.totalDelayMs = delay;
    m.token = token;
    m.outer.setPosition(mx, my).setRadius(radius).setStrokeStyle(2.5, token.colorHex, 0.9).setVisible(true);
    m.fill.setPosition(mx, my).setRadius(radius).setFillStyle(token.colorHex, 0.3).setScale(0.15).setVisible(true);
  }

  execChain(
    def: ArtifactDef,
    px: number,
    py: number,
    damage: number,
    areaMul: number,
    token: CastToken,
    enemies: EnemyManager,
    hitEnemy: HitEnemyFn,
  ): void {
    const first = findNearest(px, py, enemies.active, def.range);
    if (!first) return;
    const visited = new Set<number>();
    const points: { x: number; y: number }[] = [{ x: px, y: py }];
    let current: EnemyInstance | null = first;
    let prevX = px;
    let prevY = py;
    const maxTargets = 1 + (def.bounceCount ?? 3);
    const bounceRange = (def.bounceRange ?? 220) * areaMul;

    for (let hop = 0; hop < maxTargets && current; hop++) {
      visited.add(current.id);
      const tx: number = current.x;
      const ty: number = current.y;
      points.push({ x: tx, y: ty });
      hitEnemy(current, damage, prevX, prevY, def.knockback, token);
      prevX = tx;
      prevY = ty;
      current = findBounceTarget<EnemyInstance>(tx, ty, enemies.active, bounceRange, visited);
    }

    const arc = this.arcs[this.arcCursor];
    this.arcCursor = (this.arcCursor + 1) % this.arcs.length;
    arc.active = true;
    arc.lifeMs = 180;
    arc.maxLifeMs = 180;
    arc.gfx.clear().setAlpha(1).setVisible(true);
    arc.gfx.lineStyle(5, token.colorHex, 0.85);
    arc.gfx.beginPath();
    arc.gfx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) arc.gfx.lineTo(points[i].x, points[i].y);
    arc.gfx.strokePath();
    arc.gfx.lineStyle(2, 0xffffff, 0.95);
    arc.gfx.strokePath();
  }

  update(
    dtMs: number,
    dt: number,
    px: number,
    py: number,
    enemies: EnemyManager,
    hitEnemy: HitEnemyFn,
    spawnRingVfx: RingVfxFn,
  ): void {
    for (const b of this.blades) {
      if (!b.active) continue;
      b.lifeMs -= dtMs;
      if (b.lifeMs <= 0) {
        b.active = false;
        b.cooldowns.clear();
        b.visual.setVisible(false);
        continue;
      }
      b.angle += 4.2 * dt;
      const bx = px + Math.cos(b.angle) * b.orbitRadius;
      const by = py + Math.sin(b.angle) * b.orbitRadius;
      b.visual.setPosition(bx, by).setRotation(b.angle + Math.PI / 2);
      for (const [eid, cd] of b.cooldowns) {
        if (cd <= dtMs) b.cooldowns.delete(eid);
        else b.cooldowns.set(eid, cd - dtMs);
      }
      for (const enemy of enemies.queryCircle(bx, by, b.hitRadius)) {
        if (!enemy.active || b.cooldowns.has(enemy.id)) continue;
        b.cooldowns.set(enemy.id, b.tickIntervalMs);
        hitEnemy(enemy, b.damage, px, py, b.knockback, b.token);
      }
    }

    for (const z of this.zones) {
      if (!z.active) continue;
      z.lifeMs -= dtMs;
      if (z.lifeMs <= 0) {
        z.active = false;
        z.ring.setVisible(false);
        z.rune.setVisible(false);
        continue;
      }
      z.rune.rotation += 1.4 * dt;
      const fade = Math.min(1, z.lifeMs / 450);
      z.ring.setAlpha(fade);
      z.rune.setAlpha(fade);
      z.tickTimerMs += dtMs;
      if (z.tickTimerMs >= z.tickIntervalMs) {
        z.tickTimerMs -= z.tickIntervalMs;
        this.pulseZone(z, enemies, hitEnemy);
      }
    }

    for (const m of this.meteors) {
      if (!m.active) continue;
      m.delayLeftMs -= dtMs;
      const prog = 1 - Math.max(0, m.delayLeftMs) / Math.max(1, m.totalDelayMs);
      m.fill.setScale(0.15 + 0.85 * prog);
      if (m.delayLeftMs <= 0) {
        m.active = false;
        m.outer.setVisible(false);
        m.fill.setVisible(false);
        spawnRingVfx(m.x, m.y, m.radius, m.token.colorHex, 0.35, 0xffffff, 260);
        for (const enemy of enemies.queryCircle(m.x, m.y, m.radius)) {
          hitEnemy(enemy, m.damage, m.x, m.y, m.knockback, m.token);
        }
      }
    }

    for (const arc of this.arcs) {
      if (!arc.active) continue;
      arc.lifeMs -= dtMs;
      if (arc.lifeMs <= 0) {
        arc.active = false;
        arc.gfx.clear().setVisible(false);
        continue;
      }
      arc.gfx.setAlpha(arc.lifeMs / arc.maxLifeMs);
    }
  }

  clearAll(): void {
    for (const b of this.blades) { b.active = false; b.cooldowns.clear(); b.visual.setVisible(false); }
    for (const z of this.zones) { z.active = false; z.ring.setVisible(false); z.rune.setVisible(false); }
    for (const m of this.meteors) { m.active = false; m.outer.setVisible(false); m.fill.setVisible(false); }
    for (const arc of this.arcs) { arc.active = false; arc.gfx.clear().setVisible(false); }
  }

  private pulseZone(z: ActiveZone, enemies: EnemyManager, hitEnemy: HitEnemyFn): void {
    for (const enemy of enemies.queryCircle(z.x, z.y, z.radius)) {
      hitEnemy(enemy, z.damage, z.x, z.y, z.knockback, z.token);
    }
  }
}
