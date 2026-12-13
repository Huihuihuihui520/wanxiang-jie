// 进攻轴攻击总控：按法宝形态分发近身 / 范围 / 弹道 / 持续 / 连环，并统一结算首段湮灭

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { ARTIFACT_BY_ID } from '../data/artifacts';
import { ELEMENT_META } from '../data/elements';
import type { ArtifactDef } from '../data/types';
import { calcArtifactDamage } from '../systems/combat';
import type { CycleCastEvent } from '../systems/cycle';
import { inCircle, inSector } from '../systems/geometry';
import { findNearest } from '../systems/targeting';
import type { EnemyInstance, EnemyManager } from './EnemyManager';
import { PersistentAttacks } from './PersistentAttacks';
import { ProjectileSystem } from './ProjectileSystem';
import type { AttackCallbacks, CastToken, HitTelemetry } from './AttackTypes';

export type { AttackCallbacks, HitTelemetry };

const MAX_VFX_RINGS = 24;

export class AttackManager {
  private readonly scene: Phaser.Scene;
  private readonly projectiles: ProjectileSystem;
  private readonly persistent: PersistentAttacks;
  private readonly vfxRings: Phaser.GameObjects.Arc[] = [];
  private readonly slashGraphics: Phaser.GameObjects.Graphics;
  private vfxCursor = 0;
  private slashTimerMs = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.projectiles = new ProjectileSystem(scene);
    this.persistent = new PersistentAttacks(scene);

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
    const meta = ELEMENT_META[cast.element];
    const token: CastToken = {
      armedAnnihilate: cast.armedAnnihilate,
      pressure: cast.pressure,
      colorHex: meta.hex,
      colorCss: meta.css,
      consumed: false,
    };

    const hitEnemy = (
      enemy: EnemyInstance,
      dmg: number,
      fromX: number,
      fromY: number,
      kb: number,
      t: CastToken,
    ): void => this.hitEnemy(enemy, dmg, fromX, fromY, kb, t, enemies, callbacks);

    switch (def.form) {
      case 'melee':
        this.execMelee(def, px, py, damage, cast.areaMul, token, enemies, callbacks);
        return;
      case 'area':
        this.execArea(def, px, py, damage, cast.areaMul, token, enemies, callbacks);
        return;
      case 'chain':
        this.persistent.execChain(def, px, py, damage, cast.areaMul, token, enemies, hitEnemy);
        return;
      case 'orbit':
        this.persistent.spawnOrbit(def, damage, cast.areaMul, token);
        return;
      case 'zone':
        this.persistent.spawnZone(def, px, py, damage, cast.areaMul, token, enemies, hitEnemy);
        return;
      case 'meteor':
        this.persistent.spawnMeteor(def, px, py, damage, cast.areaMul, token, enemies);
        return;
      case 'pierce':
      case 'boomerang':
      case 'homing':
      case 'wave':
      case 'projectile':
        this.projectiles.spawnFromDef(def, def.form, px, py, damage, cast.areaMul, token, enemies);
        return;
    }
  }

  update(
    dtMs: number,
    dt: number,
    px: number,
    py: number,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
  ): void {
    if (this.slashTimerMs > 0) {
      this.slashTimerMs -= dtMs;
      if (this.slashTimerMs <= 0) this.slashGraphics.clear();
    }

    const hitEnemy = (
      enemy: EnemyInstance,
      dmg: number,
      fromX: number,
      fromY: number,
      kb: number,
      t: CastToken,
    ): void => this.hitEnemy(enemy, dmg, fromX, fromY, kb, t, enemies, callbacks);

    this.projectiles.update(dtMs, dt, px, py, enemies, hitEnemy);
    this.persistent.update(dtMs, dt, px, py, enemies, hitEnemy, (x, y, r, fc, fa, sc, dur) =>
      this.spawnRingVfx(x, y, r, fc, fa, sc, dur),
    );
  }

  clearAll(): void {
    this.slashTimerMs = 0;
    this.slashGraphics.clear();
    this.projectiles.clearAll();
    this.persistent.clearAll();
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

    for (const enemy of enemies.queryCircle(px, py, range)) {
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
