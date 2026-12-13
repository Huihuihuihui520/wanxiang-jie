// 弹道类法宝系统：普通飞弹 / 直线贯穿 / 往返飞刃 / 弧线追踪 / 宽幅罡波 + 拖尾

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import type { ArtifactDef } from '../data/types';
import { isOutsideArena } from '../systems/arena';
import { findNearest, spreadAngles } from '../systems/targeting';
import type { EnemyManager } from './EnemyManager';
import { DUMMY_CAST_TOKEN, type CastToken, type HitEnemyFn } from './AttackTypes';

type ProjectileKind = 'projectile' | 'pierce' | 'boomerang' | 'homing' | 'wave';

interface PlayerProjectile {
  active: boolean;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  radius: number;
  damage: number;
  knockback: number;
  rangeLeft: number;
  pierceLeft: number;
  returning: boolean;
  turnRate: number;
  lifeMs: number;
  trailTimerMs: number;
  token: CastToken;
  readonly hitIds: Set<number>;
  readonly visual: Phaser.GameObjects.Arc;
}

interface TrailDot {
  active: boolean;
  lifeMs: number;
  maxLifeMs: number;
  readonly visual: Phaser.GameObjects.Arc;
}

const MAX_TRAILS = 110;
const HOMING_SEARCH_RANGE = 440;

export class ProjectileSystem {
  private readonly projectiles: PlayerProjectile[] = [];
  private readonly trails: TrailDot[] = [];
  private trailCursor = 0;

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < LIMITS.maxProjectiles; i++) {
      const visual = scene.add
        .circle(0, 0, 7, 0xf5d061, 1)
        .setStrokeStyle(1.5, 0xffffff, 0.9)
        .setDepth(DEPTH.playerVfx)
        .setVisible(false);
      this.projectiles.push({
        active: false,
        kind: 'projectile',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        speed: 460,
        radius: 7,
        damage: 10,
        knockback: 0,
        rangeLeft: 0,
        pierceLeft: 1,
        returning: false,
        turnRate: 0,
        lifeMs: 0,
        trailTimerMs: 0,
        token: DUMMY_CAST_TOKEN,
        hitIds: new Set<number>(),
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
  }

  spawnFromDef(
    def: ArtifactDef,
    kind: ProjectileKind,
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
    const radius = (def.projectileRadius ?? 7) * Math.min(1.85, areaMul);

    for (const ang of angles) {
      const slot = this.projectiles.find((p) => !p.active);
      if (!slot) break;
      slot.active = true;
      slot.kind = kind;
      slot.x = px;
      slot.y = py;
      slot.vx = Math.cos(ang) * speed;
      slot.vy = Math.sin(ang) * speed;
      slot.speed = speed;
      slot.radius = radius;
      slot.damage = damage;
      slot.knockback = def.knockback;
      slot.rangeLeft = def.range * (kind === 'wave' ? Math.min(1.3, areaMul) : 1);
      slot.pierceLeft = def.pierceCount ?? 1;
      slot.returning = false;
      slot.turnRate = def.turnRate ?? 5.5;
      slot.lifeMs = kind === 'boomerang' ? 2400 : 3000;
      slot.trailTimerMs = 0;
      slot.token = token;
      slot.hitIds.clear();

      this.configureVisual(slot, ang, radius, token.colorHex);
    }
  }

  update(dtMs: number, dt: number, px: number, py: number, enemies: EnemyManager, hitEnemy: HitEnemyFn): void {
    this.updateTrails(dtMs);

    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.lifeMs -= dtMs;
      if (p.lifeMs <= 0) {
        this.deactivate(p);
        continue;
      }

      this.steerProjectile(p, dt, px, py, enemies);
      const dx = p.vx * dt;
      const dy = p.vy * dt;
      p.x += dx;
      p.y += dy;
      p.rangeLeft -= Math.hypot(dx, dy);

      p.trailTimerMs += dtMs;
      if (p.trailTimerMs >= 26) {
        p.trailTimerMs = 0;
        this.spawnTrail(p.x, p.y, Math.min(12, p.radius * 0.65), p.token.colorHex);
      }

      if (this.checkTermination(p, px, py)) {
        this.deactivate(p);
        continue;
      }

      p.visual.setPosition(p.x, p.y);
      this.resolveHits(p, dx, dy, enemies, hitEnemy);
    }
  }

  clearAll(): void {
    for (const p of this.projectiles) {
      this.deactivate(p);
    }
    for (const tr of this.trails) {
      tr.active = false;
      tr.visual.setVisible(false);
    }
  }

  private configureVisual(slot: PlayerProjectile, angle: number, radius: number, colorHex: number): void {
    slot.visual.setPosition(slot.x, slot.y).setRadius(radius).setFillStyle(colorHex, 1).setVisible(true);
    if (slot.kind === 'pierce') {
      slot.visual.setScale(2.3, 0.55).setRotation(angle);
    } else if (slot.kind === 'boomerang') {
      slot.visual.setScale(1.6, 0.68).setRotation(angle);
    } else if (slot.kind === 'homing') {
      slot.visual.setScale(1.5, 0.72).setRotation(angle);
    } else if (slot.kind === 'wave') {
      slot.visual.setScale(0.55, 2.2).setRotation(angle);
    } else {
      slot.visual.setScale(1, 1).setRotation(0);
    }
  }

  private steerProjectile(p: PlayerProjectile, dt: number, px: number, py: number, enemies: EnemyManager): void {
    if (p.kind === 'boomerang') {
      p.visual.rotation += 14 * dt;
      if (!p.returning && (p.rangeLeft <= 0 || isOutsideArena(p.x, p.y, ARENA))) {
        p.returning = true;
        p.hitIds.clear();
      }
      if (p.returning) {
        const ang = Math.atan2(py - p.y, px - p.x);
        const retSpeed = p.speed * 1.18;
        p.vx = Math.cos(ang) * retSpeed;
        p.vy = Math.sin(ang) * retSpeed;
      }
      return;
    }

    if (p.kind === 'homing') {
      const target = findNearest(p.x, p.y, enemies.active, HOMING_SEARCH_RANGE);
      if (!target) return;
      const desired = Math.atan2(target.y - p.y, target.x - p.x);
      const current = Math.atan2(p.vy, p.vx);
      const diff = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
      const maxTurn = p.turnRate * dt;
      const nextAng = current + Math.max(-maxTurn, Math.min(maxTurn, diff));
      p.vx = Math.cos(nextAng) * p.speed;
      p.vy = Math.sin(nextAng) * p.speed;
      p.visual.setRotation(nextAng);
    }
  }

  private checkTermination(p: PlayerProjectile, px: number, py: number): boolean {
    if (p.kind === 'boomerang') {
      return p.returning && Math.hypot(px - p.x, py - p.y) <= 28;
    }
    return p.rangeLeft <= 0 || isOutsideArena(p.x, p.y, ARENA);
  }

  private resolveHits(
    p: PlayerProjectile,
    dx: number,
    dy: number,
    enemies: EnemyManager,
    hitEnemy: HitEnemyFn,
  ): void {
    const hits = enemies.queryCircle(p.x, p.y, p.radius);
    if (hits.length === 0) return;

    if (p.kind === 'projectile' || p.kind === 'homing') {
      const target = hits[0];
      this.deactivate(p);
      hitEnemy(target, p.damage, p.x - dx, p.y - dy, p.knockback, p.token);
      return;
    }

    for (const enemy of hits) {
      if (!enemy.active || p.hitIds.has(enemy.id)) continue;
      p.hitIds.add(enemy.id);
      hitEnemy(enemy, p.damage, p.x - dx, p.y - dy, p.knockback, p.token);
      p.pierceLeft -= 1;
      if (p.pierceLeft <= 0) {
        this.deactivate(p);
        break;
      }
    }
  }

  private updateTrails(dtMs: number): void {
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
  }

  private spawnTrail(x: number, y: number, radius: number, color: number): void {
    const slot = this.trails[this.trailCursor];
    this.trailCursor = (this.trailCursor + 1) % MAX_TRAILS;
    slot.active = true;
    slot.lifeMs = 130;
    slot.maxLifeMs = 130;
    slot.visual.setPosition(x, y).setRadius(radius).setFillStyle(color, 0.6).setScale(1).setAlpha(0.6).setVisible(true);
  }

  private deactivate(p: PlayerProjectile): void {
    p.active = false;
    p.hitIds.clear();
    p.visual.setVisible(false);
  }
}
