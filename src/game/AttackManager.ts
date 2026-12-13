// 进攻轴攻击表现、弹道拖尾、方向刀光与首段命中触发湮灭

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { ARTIFACT_BY_ID } from '../data/artifacts';
import { ELEMENT_META } from '../data/elements';
import type { ArtifactDef } from '../data/types';
import { isOutsideArena } from '../systems/arena';
import { calcArtifactDamage } from '../systems/combat';
import type { CycleCastEvent } from '../systems/cycle';
import { inCircle, inSector } from '../systems/geometry';
import { findNearest, spreadAngles } from '../systems/targeting';
import type { EnemyInstance, EnemyKillCallback, EnemyManager } from './EnemyManager';

interface CastToken {
  readonly armedAnnihilate: boolean;
  readonly pressure: number;
  readonly colorHex: number;
  readonly colorCss: string;
  consumed: boolean;
}

interface PlayerProjectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  rangeLeft: number;
  trailTimerMs: number;
  token: CastToken;
  readonly visual: Phaser.GameObjects.Arc;
}

interface TrailDot {
  active: boolean;
  lifeMs: number;
  maxLifeMs: number;
  readonly visual: Phaser.GameObjects.Arc;
}

export interface HitTelemetry {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly damage: number;
  readonly pressure: number;
  readonly colorHex: number;
  readonly colorCss: string;
}

export interface AttackCallbacks {
  readonly onHit: (hit: HitTelemetry) => void;
  readonly onKill: EnemyKillCallback;
  readonly onAnnihilate: (x: number, y: number) => void;
}

const MAX_VFX_RINGS = 24;
const MAX_TRAILS = 110;

export class AttackManager {
  private readonly scene: Phaser.Scene;
  private readonly projectiles: PlayerProjectile[] = [];
  private readonly trails: TrailDot[] = [];
  private readonly vfxRings: Phaser.GameObjects.Arc[] = [];
  private readonly slashGraphics: Phaser.GameObjects.Graphics;
  private vfxCursor = 0;
  private trailCursor = 0;
  private slashTimerMs = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const dummyToken: CastToken = {
      armedAnnihilate: false,
      pressure: 0,
      colorHex: 0xf5d061,
      colorCss: '#f5d061',
      consumed: false,
    };
    for (let i = 0; i < LIMITS.maxProjectiles; i++) {
      const visual = scene.add
        .circle(0, 0, 7, 0xf5d061, 1)
        .setStrokeStyle(1.5, 0xffffff, 0.9)
        .setDepth(DEPTH.playerVfx)
        .setVisible(false);
      this.projectiles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 7,
        damage: 10,
        knockback: 0,
        rangeLeft: 0,
        trailTimerMs: 0,
        token: dummyToken,
        visual,
      });
    }

    for (let i = 0; i < MAX_TRAILS; i++) {
      const visual = scene.add
        .circle(0, 0, 4, 0xffffff, 0.6)
        .setDepth(DEPTH.playerVfx - 1)
        .setVisible(false);
      this.trails.push({ active: false, lifeMs: 0, maxLifeMs: 130, visual });
    }

    for (let i = 0; i < MAX_VFX_RINGS; i++) {
      const ring = scene.add
        .circle(0, 0, 40, 0xffffff, 0.16)
        .setStrokeStyle(3, 0xffffff, 0.9)
        .setDepth(DEPTH.playerVfx)
        .setVisible(false);
      this.vfxRings.push(ring);
    }

    this.slashGraphics = scene.add.graphics().setDepth(DEPTH.playerVfx);
  }

  executeCast(
    cast: CycleCastEvent,
    px: number,
    py: number,
    playerDamageMul: number,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
  ): void {
    const def = ARTIFACT_BY_ID[cast.defId];
    if (!def) return;
    const damage = calcArtifactDamage(def, cast.tier, cast.damageMul, playerDamageMul);
    const meta = ELEMENT_META[def.element];
    const token: CastToken = {
      armedAnnihilate: cast.armedAnnihilate,
      pressure: cast.pressure,
      colorHex: meta.hex,
      colorCss: meta.css,
      consumed: false,
    };

    if (def.form === 'melee') {
      this.execMelee(def, px, py, damage, cast.areaMul, token, enemies, callbacks);
      return;
    }
    if (def.form === 'area') {
      this.execArea(def, px, py, damage, cast.areaMul, token, enemies, callbacks);
      return;
    }
    this.execProjectile(def, px, py, damage, cast.areaMul, token, enemies);
  }

  update(dtMs: number, dt: number, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    if (this.slashTimerMs > 0) {
      this.slashTimerMs -= dtMs;
      if (this.slashTimerMs <= 0) this.slashGraphics.clear();
    }

    for (const tr of this.trails) {
      if (!tr.active) continue;
      tr.lifeMs -= dtMs;
      if (tr.lifeMs <= 0) {
        tr.active = false;
        tr.visual.setVisible(false);
        continue;
      }
      const r = tr.lifeMs / tr.maxLifeMs;
      tr.visual.setScale(r).setAlpha(0.55 * r);
    }

    for (const p of this.projectiles) {
      if (!p.active) continue;
      const dx = p.vx * dt;
      const dy = p.vy * dt;
      p.x += dx;
      p.y += dy;
      p.rangeLeft -= Math.hypot(dx, dy);

      p.trailTimerMs += dtMs;
      if (p.trailTimerMs >= 26) {
        p.trailTimerMs = 0;
        this.spawnTrail(p.x, p.y, p.radius * 0.72, p.token.colorHex);
      }

      if (p.rangeLeft <= 0 || isOutsideArena(p.x, p.y, ARENA)) {
        p.active = false;
        p.visual.setVisible(false);
        continue;
      }

      p.visual.setPosition(p.x, p.y);
      const hits = enemies.queryCircle(p.x, p.y, p.radius);
      if (hits.length === 0) continue;

      const target = hits[0];
      p.active = false;
      p.visual.setVisible(false);
      this.hitEnemy(target, p.damage, p.x - dx, p.y - dy, p.knockback, p.token, enemies, callbacks);
    }
  }

  clearAll(): void {
    this.slashTimerMs = 0;
    this.slashGraphics.clear();
    for (const p of this.projectiles) {
      p.active = false;
      p.visual.setVisible(false);
    }
    for (const tr of this.trails) {
      tr.active = false;
      tr.visual.setVisible(false);
    }
    for (const r of this.vfxRings) {
      this.scene.tweens?.killTweensOf(r);
      r.setVisible(false);
    }
  }

  private execMelee(
    def: ArtifactDef,
    px: number,
    py: number,
    damage: number,
    areaMul: number,
    token: CastToken,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
  ): void {
    const range = def.range * areaMul;
    const nearest = findNearest(px, py, enemies.active, range * 1.4);
    const angle = nearest ? Math.atan2(nearest.y - py, nearest.x - px) : 0;
    const fullCircle = def.arcOrRadius >= Math.PI * 1.9;
    if (fullCircle) {
      this.spawnRingVfx(px, py, range, token.colorHex, 0.24, token.colorHex, 180);
    } else {
      this.drawSlashArc(px, py, range, angle, def.arcOrRadius, token.colorHex);
    }

    const nearby = enemies.queryCircle(px, py, range);
    for (const enemy of nearby) {
      const hit = fullCircle
        ? inCircle(px, py, range, enemy.x, enemy.y, enemy.radius)
        : inSector(px, py, angle, def.arcOrRadius, range, enemy.x, enemy.y, enemy.radius);
      if (!hit) continue;
      this.hitEnemy(enemy, damage, px, py, def.knockback, token, enemies, callbacks);
    }
  }

  private execArea(
    def: ArtifactDef,
    px: number,
    py: number,
    damage: number,
    areaMul: number,
    token: CastToken,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
  ): void {
    const nearest = findNearest(px, py, enemies.active, def.range);
    const tx = nearest ? nearest.x : px + 90;
    const ty = nearest ? nearest.y : py;
    const blastRadius = def.arcOrRadius * areaMul;
    this.spawnRingVfx(tx, ty, blastRadius, token.colorHex, 0.28, 0xffffff, 220);

    for (const enemy of enemies.queryCircle(tx, ty, blastRadius)) {
      this.hitEnemy(enemy, damage, tx, ty, def.knockback, token, enemies, callbacks);
    }
  }

  private execProjectile(
    def: ArtifactDef,
    px: number,
    py: number,
    damage: number,
    areaMul: number,
    token: CastToken,
    enemies: EnemyManager,
  ): void {
    const nearest = findNearest(px, py, enemies.active, def.range);
    const baseAngle = nearest ? Math.atan2(nearest.y - py, nearest.x - px) : 0;
    const count = def.projectileCount ?? 1;
    const angles = spreadAngles(baseAngle, count, def.spreadRad ?? 0.2);
    const speed = def.projectileSpeed ?? 460;
    const radius = (def.projectileRadius ?? 7) * Math.min(1.8, areaMul);

    for (const ang of angles) {
      const slot = this.projectiles.find((p) => !p.active);
      if (!slot) break;
      slot.active = true;
      slot.x = px;
      slot.y = py;
      slot.vx = Math.cos(ang) * speed;
      slot.vy = Math.sin(ang) * speed;
      slot.radius = radius;
      slot.damage = damage;
      slot.knockback = def.knockback;
      slot.rangeLeft = def.range;
      slot.trailTimerMs = 0;
      slot.token = token;
      slot.visual.setPosition(px, py).setRadius(radius).setFillStyle(token.colorHex, 1).setVisible(true);
    }
  }

  private hitEnemy(
    enemy: EnemyInstance,
    damage: number,
    fromX: number,
    fromY: number,
    knockback: number,
    token: CastToken,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
  ): void {
    const hitX = enemy.x;
    const hitY = enemy.y;
    const dx = hitX - fromX;
    const dy = hitY - fromY;
    const len = Math.hypot(dx, dy) || 1;
    enemies.damage(enemy, damage, fromX, fromY, knockback, callbacks.onKill);
    callbacks.onHit({
      x: hitX,
      y: hitY,
      dirX: dx / len,
      dirY: dy / len,
      damage,
      pressure: token.pressure,
      colorHex: token.colorHex,
      colorCss: token.colorCss,
    });
    if (token.armedAnnihilate && !token.consumed) {
      token.consumed = true;
      callbacks.onAnnihilate(hitX, hitY);
    }
  }

  private drawSlashArc(px: number, py: number, radius: number, angle: number, arcRad: number, color: number): void {
    this.slashGraphics.clear();
    this.slashGraphics.fillStyle(color, 0.28);
    this.slashGraphics.lineStyle(4, 0xffffff, 0.9);
    this.slashGraphics.beginPath();
    this.slashGraphics.moveTo(px, py);
    this.slashGraphics.arc(px, py, radius, angle - arcRad / 2, angle + arcRad / 2, false);
    this.slashGraphics.closePath();
    this.slashGraphics.fillPath();
    this.slashGraphics.strokePath();
    this.slashTimerMs = 120;
  }

  private spawnTrail(x: number, y: number, radius: number, color: number): void {
    const slot = this.trails[this.trailCursor];
    this.trailCursor = (this.trailCursor + 1) % MAX_TRAILS;
    slot.active = true;
    slot.lifeMs = 130;
    slot.maxLifeMs = 130;
    slot.visual.setPosition(x, y).setRadius(radius).setFillStyle(color, 0.6).setScale(1).setAlpha(0.6).setVisible(true);
  }

  private spawnRingVfx(
    x: number,
    y: number,
    radius: number,
    fillColor: number,
    fillAlpha: number,
    strokeColor: number,
    durationMs: number,
  ): void {
    const ring = this.vfxRings[this.vfxCursor];
    this.vfxCursor = (this.vfxCursor + 1) % MAX_VFX_RINGS;
    this.scene.tweens.killTweensOf(ring);
    ring
      .setPosition(x, y)
      .setRadius(radius)
      .setFillStyle(fillColor, fillAlpha)
      .setStrokeStyle(3, strokeColor, 0.95)
      .setScale(0.35)
      .setAlpha(1)
      .setVisible(true);
    this.scene.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: durationMs,
      onComplete: () => ring.setVisible(false),
    });
  }
}
