// 进攻轴攻击表现、投射物对象池与五行湮灭爆结算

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
import type { EnemyInstance, EnemyManager } from './EnemyManager';

interface CastToken {
  readonly armedAnnihilate: boolean;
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
  token: CastToken;
  readonly visual: Phaser.GameObjects.Arc;
}

export interface AttackCallbacks {
  readonly onHit: () => void;
  readonly onKill: (x: number, y: number, orbValue: number) => void;
  readonly onAnnihilate: (x: number, y: number) => void;
}

const MAX_VFX_RINGS = 24;

export class AttackManager {
  private readonly scene: Phaser.Scene;
  private readonly projectiles: PlayerProjectile[] = [];
  private readonly vfxRings: Phaser.GameObjects.Arc[] = [];
  private vfxCursor = 0;
  private lastFloatMs = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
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
        token: { armedAnnihilate: false, consumed: false },
        visual,
      });
    }

    for (let i = 0; i < MAX_VFX_RINGS; i++) {
      const ring = scene.add
        .circle(0, 0, 40, 0xffffff, 0.16)
        .setStrokeStyle(3, 0xffffff, 0.9)
        .setDepth(DEPTH.playerVfx)
        .setVisible(false);
      this.vfxRings.push(ring);
    }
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
    const color = ELEMENT_META[def.element].hex;
    const token: CastToken = { armedAnnihilate: cast.armedAnnihilate, consumed: false };

    if (def.form === 'melee') {
      this.execMelee(def, px, py, damage, cast.areaMul, color, token, enemies, callbacks);
      return;
    }
    if (def.form === 'area') {
      this.execArea(def, px, py, damage, cast.areaMul, color, token, enemies, callbacks);
      return;
    }
    this.execProjectile(def, px, py, damage, cast.areaMul, color, token, enemies);
  }

  update(dt: number, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      const dx = p.vx * dt;
      const dy = p.vy * dt;
      p.x += dx;
      p.y += dy;
      p.rangeLeft -= Math.hypot(dx, dy);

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

  /** 播放五行湮灭爆全屏冲击波与飘字 */
  playAnnihilationVfx(x: number, y: number, radius: number): void {
    this.spawnRingVfx(x, y, radius, 0xf97316, 0.34, 0xfef08a, 280);
    this.spawnFloatingText(x, y - 16, '湮灭!', '#fef08a');
  }

  clearAll(): void {
    for (const p of this.projectiles) {
      p.active = false;
      p.visual.setVisible(false);
    }
    for (const r of this.vfxRings) {
      this.scene.tweens.killTweensOf(r);
      r.setVisible(false);
    }
  }

  private execMelee(
    def: ArtifactDef,
    px: number,
    py: number,
    damage: number,
    areaMul: number,
    color: number,
    token: CastToken,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
  ): void {
    const range = def.range * areaMul;
    const nearest = findNearest(px, py, enemies.active, range * 1.4);
    const angle = nearest ? Math.atan2(nearest.y - py, nearest.x - px) : 0;
    const fullCircle = def.arcOrRadius >= Math.PI * 1.9;
    const vfxX = fullCircle ? px : px + Math.cos(angle) * (range * 0.45);
    const vfxY = fullCircle ? py : py + Math.sin(angle) * (range * 0.45);
    this.spawnRingVfx(vfxX, vfxY, fullCircle ? range : range * 0.6, color, 0.22, color, 180);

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
    color: number,
    token: CastToken,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
  ): void {
    const nearest = findNearest(px, py, enemies.active, def.range);
    const tx = nearest ? nearest.x : px + 90;
    const ty = nearest ? nearest.y : py;
    const blastRadius = def.arcOrRadius * areaMul;
    this.spawnRingVfx(tx, ty, blastRadius, color, 0.26, 0xffffff, 220);

    const hits = enemies.queryCircle(tx, ty, blastRadius);
    for (const enemy of hits) {
      this.hitEnemy(enemy, damage, tx, ty, def.knockback, token, enemies, callbacks);
    }
  }

  private execProjectile(
    def: ArtifactDef,
    px: number,
    py: number,
    damage: number,
    areaMul: number,
    color: number,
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
      slot.token = token;
      slot.visual.setPosition(px, py).setRadius(radius).setFillStyle(color, 1).setVisible(true);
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
    enemies.damage(enemy, damage, fromX, fromY, knockback, callbacks.onKill);
    callbacks.onHit();
    if (token.armedAnnihilate && !token.consumed) {
      token.consumed = true;
      callbacks.onAnnihilate(hitX, hitY);
    }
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

  private spawnFloatingText(x: number, y: number, label: string, color: string): void {
    const now = performance.now();
    if (now - this.lastFloatMs < 140) return;
    this.lastFloatMs = now;
    const txt = this.scene.add
      .text(x, y, label, { fontSize: '20px', color, fontStyle: 'bold', stroke: '#0b0d14', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(DEPTH.floatingText);
    this.scene.tweens.add({
      targets: txt,
      y: y - 34,
      alpha: 0,
      duration: 420,
      onComplete: () => txt.destroy(),
    });
  }
}
