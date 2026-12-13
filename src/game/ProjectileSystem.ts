// 御剑飞刺与反弹灵弹系统：自动索敌精英/肉盾往返穿刺 3 次、4 阶十字剑气、反弹敌弹

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import type { ArtifactDef } from '../data/types';
import { isOutsideArena } from '../systems/arena';
import { spreadAngles } from '../systems/targeting';
import type { EnemyInstance, EnemyManager } from './EnemyManager';
import type { ReflectedBulletSeed } from './EnemyAux';
import { DUMMY_CAST_TOKEN, type CastToken, type HitEnemyFn } from './AttackTypes';

type ProjKind = 'flying_sword' | 'reflected_bullet';

interface FlightSword {
  active: boolean;
  kind: ProjKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  radius: number;
  damage: number;
  knockback: number;
  passesLeft: number;
  overshootMs: number;
  returning: boolean;
  lifeMs: number;
  trailTimerMs: number;
  targetId: number;
  crossSlashOnReturn: boolean;
  clearRadiusMul: number;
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

export class ProjectileSystem {
  private readonly items: FlightSword[] = [];
  private readonly trails: TrailDot[] = [];
  private trailCursor = 0;

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < LIMITS.maxProjectiles; i++) {
      const visual = scene.add
        .circle(0, 0, 8, 0xf5d061, 1)
        .setStrokeStyle(1.5, 0xffffff, 0.9)
        .setDepth(DEPTH.playerVfx)
        .setVisible(false);
      this.items.push({
        active: false,
        kind: 'flying_sword',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        speed: 540,
        radius: 12,
        damage: 18,
        knockback: 180,
        passesLeft: 3,
        overshootMs: 0,
        returning: false,
        lifeMs: 0,
        trailTimerMs: 0,
        targetId: -1,
        crossSlashOnReturn: false,
        clearRadiusMul: 1,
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

  spawnFlyingSword(
    def: ArtifactDef,
    px: number,
    py: number,
    damage: number,
    areaMul: number,
    token: CastToken,
    enemies: EnemyManager,
    clearRadiusMul: number,
  ): void {
    const target = enemies.findPriorityTarget(px, py, def.range * 1.2, 'elite_or_tank');
    const baseAngle = target ? Math.atan2(target.y - py, target.x - px) : 0;
    const count = token.tier >= 3 ? 2 : 1;
    const angles = spreadAngles(baseAngle, count, 0.35);
    const speed = def.projectileSpeed ?? 540;
    const radius = def.arcOrRadius * Math.min(1.6, areaMul);

    for (const ang of angles) {
      const slot = this.items.find((p) => !p.active);
      if (!slot) break;
      slot.active = true;
      slot.kind = 'flying_sword';
      slot.x = px;
      slot.y = py;
      slot.vx = Math.cos(ang) * speed;
      slot.vy = Math.sin(ang) * speed;
      slot.speed = speed;
      slot.radius = radius;
      slot.damage = damage;
      slot.knockback = def.knockback;
      slot.passesLeft = 3;
      slot.overshootMs = 0;
      slot.returning = false;
      slot.lifeMs = 3400;
      slot.trailTimerMs = 0;
      slot.targetId = target ? target.id : -1;
      slot.crossSlashOnReturn = token.tier >= 4;
      slot.clearRadiusMul = clearRadiusMul;
      slot.token = token;
      slot.hitIds.clear();
      slot.visual.setPosition(px, py).setRadius(radius).setScale(2.1, 0.52).setRotation(ang).setFillStyle(token.colorHex, 1).setVisible(true);
    }
  }

  spawnReflectedBullets(
    seeds: readonly ReflectedBulletSeed[],
    damage: number,
    token: CastToken,
  ): void {
    for (const s of seeds) {
      const slot = this.items.find((p) => !p.active);
      if (!slot) break;
      const spd = Math.hypot(s.vx, s.vy) || 340;
      const ang = Math.atan2(s.vy, s.vx);
      slot.active = true;
      slot.kind = 'reflected_bullet';
      slot.x = s.x;
      slot.y = s.y;
      slot.vx = s.vx;
      slot.vy = s.vy;
      slot.speed = spd;
      slot.radius = 9;
      slot.damage = damage;
      slot.knockback = 180;
      slot.passesLeft = 1;
      slot.overshootMs = 0;
      slot.returning = false;
      slot.lifeMs = 1800;
      slot.trailTimerMs = 0;
      slot.targetId = -1;
      slot.crossSlashOnReturn = false;
      slot.clearRadiusMul = 1;
      slot.token = token;
      slot.hitIds.clear();
      slot.visual.setPosition(s.x, s.y).setRadius(9).setScale(1, 1).setRotation(ang).setFillStyle(token.colorHex, 1).setVisible(true);
    }
  }

  update(
    dtMs: number,
    dt: number,
    px: number,
    py: number,
    enemies: EnemyManager,
    hitEnemy: HitEnemyFn,
    onCrossSlash: (px: number, py: number, damage: number, token: CastToken) => void,
    onBulletCleared: (x: number, y: number) => void,
  ): void {
    this.updateTrails(dtMs);

    for (const p of this.items) {
      if (!p.active) continue;
      p.lifeMs -= dtMs;
      if (p.lifeMs <= 0) {
        this.deactivate(p);
        continue;
      }

      if (p.kind === 'flying_sword') {
        this.steerSword(p, dtMs, dt, px, py, enemies);
      }

      const dx = p.vx * dt;
      const dy = p.vy * dt;
      p.x += dx;
      p.y += dy;

      p.trailTimerMs += dtMs;
      if (p.trailTimerMs >= 26) {
        p.trailTimerMs = 0;
        this.spawnTrail(p.x, p.y, Math.min(10, p.radius * 0.6), p.token.colorHex);
      }

      if (p.kind === 'flying_sword') {
        if (p.token.bulletClear && enemies.clearBulletsInRadius(p.x, p.y, p.radius * 1.6 * p.clearRadiusMul) > 0) {
          onBulletCleared(p.x, p.y);
        }
        if (p.token.element === 'water') {
          enemies.slowBulletsInRadius(p.x, p.y, p.radius * 1.8, 0.55, 800);
        }
      }

      if (p.kind === 'reflected_bullet' && isOutsideArena(p.x, p.y, ARENA)) {
        this.deactivate(p);
        continue;
      }

      if (p.kind === 'flying_sword' && p.returning && Math.hypot(px - p.x, py - p.y) <= 28) {
        const crossDmg = Math.round(p.damage * 1.35);
        const crossToken = p.token;
        const doCross = p.crossSlashOnReturn;
        this.deactivate(p);
        if (doCross) onCrossSlash(px, py, crossDmg, crossToken);
        continue;
      }

      p.visual.setPosition(p.x, p.y).setRotation(Math.atan2(p.vy, p.vx));
      this.resolveHits(p, dx, dy, enemies, hitEnemy);
    }
  }

  clearAll(): void {
    for (const p of this.items) this.deactivate(p);
    for (const tr of this.trails) {
      tr.active = false;
      tr.visual.setVisible(false);
    }
  }

  private steerSword(p: FlightSword, dtMs: number, dt: number, px: number, py: number, enemies: EnemyManager): void {
    if (p.returning) {
      const ang = Math.atan2(py - p.y, px - p.x);
      p.vx = Math.cos(ang) * p.speed * 1.25;
      p.vy = Math.sin(ang) * p.speed * 1.25;
      return;
    }

    if (p.overshootMs > 0) {
      p.overshootMs -= dtMs;
      if (p.overshootMs <= 0) {
        p.hitIds.clear();
        p.passesLeft -= 1;
        if (p.passesLeft <= 0) {
          p.returning = true;
          p.hitIds.clear();
        }
      }
      return;
    }

    let target: EnemyInstance | null = enemies.active.find((e) => e.active && e.id === p.targetId) ?? null;
    if (!target) {
      target = enemies.findPriorityTarget(p.x, p.y, 460, 'elite_or_tank');
      if (target) p.targetId = target.id;
    }
    if (!target) {
      if (isOutsideArena(p.x, p.y, ARENA)) p.returning = true;
      return;
    }

    const desired = Math.atan2(target.y - p.y, target.x - p.x);
    const current = Math.atan2(p.vy, p.vx);
    const diff = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
    const maxTurn = 7.5 * dt;
    const next = current + Math.max(-maxTurn, Math.min(maxTurn, diff));
    p.vx = Math.cos(next) * p.speed;
    p.vy = Math.sin(next) * p.speed;
  }

  private resolveHits(
    p: FlightSword,
    dx: number,
    dy: number,
    enemies: EnemyManager,
    hitEnemy: HitEnemyFn,
  ): void {
    const hits = enemies.queryCircle(p.x, p.y, p.radius);
    if (hits.length === 0) return;

    if (p.kind === 'reflected_bullet') {
      const target = hits[0];
      this.deactivate(p);
      hitEnemy(target, p.damage, p.x - dx, p.y - dy, p.knockback, p.token);
      return;
    }

    let hitAny = false;
    for (const enemy of hits) {
      if (!enemy.active || p.hitIds.has(enemy.id)) continue;
      p.hitIds.add(enemy.id);
      hitEnemy(enemy, p.damage, p.x - dx, p.y - dy, p.knockback, p.token);
      hitAny = true;
    }
    if (hitAny && !p.returning && p.overshootMs <= 0) {
      p.overshootMs = 150;
    }
  }

  private updateTrails(dtMs: number): void {
    for (const tr of this.trails) {
      if (!tr.active) continue;
      tr.lifeMs -= dtMs;
      if (tr.lifeMs <= 0) { tr.active = false; tr.visual.setVisible(false); continue; }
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

  private deactivate(p: FlightSword): void {
    p.active = false;
    p.hitIds.clear();
    p.visual.setVisible(false);
  }
}
