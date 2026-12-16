// v3.0 己方投射物对象池（上限 160，超限 FIFO 优先回收 isDerived=true 弹道）

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { VFX_BY_ID, type VfxId } from '../data/vfxCatalog';
import { onSegment } from '../systems/geometry';
import { acquirePoolSlot } from '../systems/poolEvict';
import { distanceSq } from '../systems/vec';
import { DERIVED_TOKEN_BASE, type AttackCallbacks, type CastToken, type HitEnemyFn } from './AttackTypes';
import type { EnemyInstance, EnemyManager } from './EnemyManager';
import { applySpriteVfx } from './PixelVfxManager';

export interface ProjectileSpawn {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly lineHalfWidth?: number;
  readonly damage: number;
  readonly knockback: number;
  readonly lifeMs: number;
  readonly pierceLeft: number;
  readonly homingTurnRad?: number;
  readonly vfxId?: VfxId;
  readonly token: CastToken;
}

interface ProjSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  lineHalfWidth: number;
  damage: number;
  knockback: number;
  lifeMs: number;
  pierceLeft: number;
  homingTurnRad: number;
  token: CastToken;
  readonly hitIds: Set<number>;
  readonly visual: Phaser.GameObjects.Sprite;
}

export class ProjectileSystem {
  private readonly pool: ProjSlot[] = [];
  private readonly activeList: ProjSlot[] = [];
  private readonly updateScratch: ProjSlot[] = [];
  private readonly hitScratch: EnemyInstance[] = [];

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < LIMITS.maxProjectiles; i++) {
      const visual = scene.add
        .sprite(0, 0, VFX_BY_ID.proj_needle.key, 0)
        .setDepth(DEPTH.playerVfx)
        .setVisible(false);
      this.pool.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 5,
        lineHalfWidth: 0,
        damage: 10,
        knockback: 50,
        lifeMs: 1000,
        pierceLeft: 0,
        homingTurnRad: 0,
        token: DERIVED_TOKEN_BASE,
        hitIds: new Set(),
        visual,
      });
    }
  }

  get activeCount(): number {
    return this.activeList.length;
  }

  spawn(
    cfg: ProjectileSpawn,
    batchCounters?: Map<number, number>,
    onEvictBatch?: (batchId: number) => void,
  ): void {
    const { slot, evicted } = acquirePoolSlot(this.pool, this.activeList, (s) => s.token.isDerived);
    if (!slot) return;
    if (evicted && slot.token.batchId !== null && batchCounters) {
      this.decrementBatchCounter(slot.token.batchId, batchCounters, onEvictBatch);
    }

    slot.active = true;
    slot.x = cfg.x;
    slot.y = cfg.y;
    slot.vx = cfg.vx;
    slot.vy = cfg.vy;
    slot.radius = cfg.radius;
    slot.lineHalfWidth = cfg.lineHalfWidth ?? 0;
    slot.damage = Math.max(1, Math.round(cfg.damage));
    slot.knockback = cfg.knockback;
    slot.lifeMs = Math.min(LIMITS.maxProjectileLifetimeMs, cfg.lifeMs);
    slot.pierceLeft = cfg.pierceLeft;
    slot.homingTurnRad = cfg.homingTurnRad ?? 0;
    slot.token = cfg.token;
    slot.hitIds.clear();

    const vfxId = cfg.vfxId ?? this.pickVfxId(cfg.token);
    const scale = this.pickScale(vfxId, cfg.radius, cfg.lineHalfWidth ?? 0);
    applySpriteVfx(slot.visual, vfxId, cfg.token.colorHex);
    slot.visual
      .setScale(scale)
      .setPosition(slot.x, slot.y)
      .setRotation(Math.atan2(slot.vy, slot.vx))
      .setVisible(true);

    if (cfg.token.batchId !== null && batchCounters) {
      batchCounters.set(cfg.token.batchId, (batchCounters.get(cfg.token.batchId) ?? 0) + 1);
    }
  }

  update(
    dtMs: number,
    enemies: EnemyManager,
    hitEnemy: HitEnemyFn,
    callbacks: AttackCallbacks,
    batchCounters: Map<number, number>,
  ): void {
    const dt = dtMs / 1000;
    const snapshot = this.updateScratch;
    snapshot.length = this.activeList.length;
    for (let i = 0; i < this.activeList.length; i++) snapshot[i] = this.activeList[i];

    for (let i = snapshot.length - 1; i >= 0; i--) {
      const p = snapshot[i];
      if (!p.active) continue;

      p.lifeMs -= dtMs;
      if (p.lifeMs <= 0) {
        this.deactivateSlot(p, callbacks, batchCounters);
        continue;
      }

      if (p.homingTurnRad > 0) {
        const target = enemies.findPriorityTarget(p.x, p.y, 420, 'lowest_hp');
        if (target) this.steerToward(p, target.x, target.y, p.homingTurnRad * dt);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (
        p.x < ARENA.left + p.radius ||
        p.x > ARENA.right - p.radius ||
        p.y < ARENA.top + p.radius ||
        p.y > ARENA.bottom - p.radius
      ) {
        this.deactivateSlot(p, callbacks, batchCounters);
        continue;
      }

      p.visual.setPosition(p.x, p.y).setRotation(Math.atan2(p.vy, p.vx));
      if (!this.checkEnemyHits(p, enemies, hitEnemy)) {
        this.deactivateSlot(p, callbacks, batchCounters);
      }
    }
  }

  clearAll(): void {
    for (const p of this.pool) {
      p.active = false;
      p.hitIds.clear();
      p.visual.setScale(1).setVisible(false);
    }
    this.activeList.length = 0;
  }

  private checkEnemyHits(p: ProjSlot, enemies: EnemyManager, hitEnemy: HitEnemyFn): boolean {
    if (p.lineHalfWidth > 0) {
      const spd = Math.hypot(p.vx, p.vy) || 1;
      const nx = -p.vy / spd;
      const ny = p.vx / spd;
      const ax = p.x - nx * p.lineHalfWidth;
      const ay = p.y - ny * p.lineHalfWidth;
      const bx = p.x + nx * p.lineHalfWidth;
      const by = p.y + ny * p.lineHalfWidth;

      const hits = this.hitScratch;
      hits.length = 0;
      for (const e of enemies.queryCircle(p.x, p.y, p.lineHalfWidth + p.radius)) {
        if (p.hitIds.has(e.id)) continue;
        if (onSegment(ax, ay, bx, by, p.radius, e.x, e.y, e.radius)) hits.push(e);
      }
      for (const e of hits) {
        p.hitIds.add(e.id);
        hitEnemy(e, p.damage, p.x, p.y, p.knockback, p.token, true);
        if (p.pierceLeft <= 0) return false;
        p.pierceLeft -= 1;
      }
      return true;
    }

    for (const e of enemies.queryCircle(p.x, p.y, p.radius)) {
      if (p.hitIds.has(e.id)) continue;
      p.hitIds.add(e.id);
      hitEnemy(e, p.damage, p.x, p.y, p.knockback, p.token, true);
      if (p.pierceLeft <= 0) return false;
      p.pierceLeft -= 1;
    }
    return true;
  }

  private steerToward(p: ProjSlot, tx: number, ty: number, maxRad: number): void {
    const cur = Math.atan2(p.vy, p.vx);
    const dst = Math.atan2(ty - p.y, tx - p.x);
    let diff = dst - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const next = cur + Phaser.Math.Clamp(diff, -maxRad, maxRad);
    const spd = Math.hypot(p.vx, p.vy);
    p.vx = Math.cos(next) * spd;
    p.vy = Math.sin(next) * spd;
  }

  private pickVfxId(token: CastToken): VfxId {
    if (token.skillId === 'W05') return 'proj_flying_sword';
    if (token.skillId === 'W07') return 'proj_qi_blade';
    return 'proj_needle';
  }

  private pickScale(vfxId: VfxId, radius: number, lineHalfWidth: number): number {
    if (vfxId === 'proj_qi_blade' && lineHalfWidth > 0) {
      return Math.max(1.0, (lineHalfWidth * 2) / 30);
    }
    if (vfxId === 'proj_flying_sword') return 1.1;
    if (vfxId === 'proj_needle') return Math.max(0.8, radius / 5);
    return Math.max(0.85, radius / 7);
  }

  private decrementBatchCounter(
    batchId: number,
    batchCounters: Map<number, number>,
    onEvictBatch?: (batchId: number) => void,
  ): void {
    const left = (batchCounters.get(batchId) ?? 1) - 1;
    if (left <= 0) {
      batchCounters.delete(batchId);
      onEvictBatch?.(batchId);
    } else {
      batchCounters.set(batchId, left);
    }
  }

  private deactivateSlot(
    p: ProjSlot,
    callbacks: AttackCallbacks,
    batchCounters: Map<number, number>,
  ): void {
    const idx = this.activeList.indexOf(p);
    if (idx >= 0) this.activeList.splice(idx, 1);
    p.active = false;
    p.hitIds.clear();
    p.visual.setScale(1).setVisible(false);

    if (p.token.batchId !== null) {
      const left = (batchCounters.get(p.token.batchId) ?? 1) - 1;
      if (left <= 0) {
        batchCounters.delete(p.token.batchId);
        callbacks.onReleaseBatch(p.token.batchId);
      } else {
        batchCounters.set(p.token.batchId, left);
      }
    }
  }
}

export function isBatchActiveInProj(batchCounters: ReadonlyMap<number, number>, batchId: number): boolean {
  return (batchCounters.get(batchId) ?? 0) > 0 && distanceSq(0, 0, 1, 0) > 0;
}
