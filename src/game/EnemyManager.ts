// 敌人对象池、空间网格查询与 AI（近战、冲锋精英、远程弹幕妖兽）

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { ENEMY_DEFS } from '../data/waves';
import type { EnemyDef, EnemyKind } from '../data/types';
import { clampToArena } from '../systems/arena';
import { applyKnockback } from '../systems/combat';
import type { Rng } from '../systems/rng';
import { SpatialGrid } from '../systems/spatialGrid';
import { distanceSq } from '../systems/vec';
import { EnemyAux, type TelegraphHandle } from './EnemyAux';

export interface EnemyInstance {
  readonly id: number;
  active: boolean;
  kind: EnemyKind;
  def: EnemyDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  flashMs: number;
  aiState: 'chase' | 'telegraph' | 'charge';
  aiTimerMs: number;
  chargeDirX: number;
  chargeDirY: number;
  chargeLeft: number;
  telegraph: TelegraphHandle | null;
  readonly body: Phaser.GameObjects.Arc;
  readonly hpBg: Phaser.GameObjects.Rectangle;
  readonly hpFill: Phaser.GameObjects.Rectangle;
}

export interface EnemyTickResult {
  readonly contactDamage: number;
  readonly bulletDamage: number;
}

export class EnemyManager {
  private readonly pool: EnemyInstance[] = [];
  private readonly activeList: EnemyInstance[] = [];
  private readonly grid = new SpatialGrid<EnemyInstance>(LIMITS.spatialGridCellSize);
  private readonly queryScratch: EnemyInstance[] = [];
  private readonly aux: EnemyAux;

  constructor(scene: Phaser.Scene) {
    this.aux = new EnemyAux(scene);
    for (let i = 0; i < LIMITS.maxEnemies; i++) {
      const body = scene.add.circle(0, 0, 14, 0x94a3b8, 1).setDepth(DEPTH.entities).setVisible(false);
      const hpBg = scene.add.rectangle(0, 0, 28, 4, 0x0f172a, 0.9).setDepth(DEPTH.entities).setVisible(false);
      const hpFill = scene.add.rectangle(0, 0, 28, 4, 0xef4444, 1).setDepth(DEPTH.entities).setVisible(false);
      this.pool.push({
        id: i + 1,
        active: false,
        kind: 'grunt',
        def: ENEMY_DEFS.grunt,
        x: 0,
        y: 0,
        hp: 0,
        maxHp: 1,
        radius: 14,
        flashMs: 0,
        aiState: 'chase',
        aiTimerMs: 0,
        chargeDirX: 1,
        chargeDirY: 0,
        chargeLeft: 0,
        telegraph: null,
        body,
        hpBg,
        hpFill,
      });
    }
  }

  get active(): readonly EnemyInstance[] {
    return this.activeList;
  }

  get count(): number {
    return this.activeList.length;
  }

  spawn(kind: EnemyKind, hpMultiplier: number, rng: Rng): boolean {
    const slot = this.pool.find((e) => !e.active);
    if (!slot) return false;
    const def = ENEMY_DEFS[kind];
    const pad = def.radius + 10;
    const edge = Math.floor(rng() * 4);
    let x = ARENA.centerX;
    let y = ARENA.centerY;
    if (edge === 0) {
      x = ARENA.left + pad + rng() * (ARENA.width - pad * 2);
      y = ARENA.top + pad;
    } else if (edge === 1) {
      x = ARENA.left + pad + rng() * (ARENA.width - pad * 2);
      y = ARENA.bottom - pad;
    } else if (edge === 2) {
      x = ARENA.left + pad;
      y = ARENA.top + pad + rng() * (ARENA.height - pad * 2);
    } else {
      x = ARENA.right - pad;
      y = ARENA.top + pad + rng() * (ARENA.height - pad * 2);
    }

    slot.active = true;
    slot.kind = kind;
    slot.def = def;
    slot.x = x;
    slot.y = y;
    slot.maxHp = Math.max(1, Math.round(def.hp * hpMultiplier));
    slot.hp = slot.maxHp;
    slot.radius = def.radius;
    slot.flashMs = 0;
    slot.aiState = 'chase';
    slot.aiTimerMs = 0;
    slot.chargeLeft = 0;
    slot.telegraph = null;

    slot.body
      .setPosition(x, y)
      .setRadius(def.radius)
      .setFillStyle(def.color, 1)
      .setStrokeStyle(def.isElite ? 3 : 1.5, def.isElite ? 0xfef08a : 0x0f172a, 1)
      .setVisible(true);
    this.syncHpBar(slot);
    this.activeList.push(slot);
    return true;
  }

  /** 在圆形范围内检索活跃敌人（使用空间网格加速） */
  queryCircle(cx: number, cy: number, radius: number): EnemyInstance[] {
    const candidates = this.grid.queryRadius(cx, cy, radius + 30, this.queryScratch);
    const hits: EnemyInstance[] = [];
    for (const enemy of candidates) {
      if (!enemy.active) continue;
      if (distanceSq(cx, cy, enemy.x, enemy.y) <= (radius + enemy.radius) ** 2) {
        hits.push(enemy);
      }
    }
    return hits;
  }

  damage(
    enemy: EnemyInstance,
    amount: number,
    fromX: number,
    fromY: number,
    knockbackDist: number,
    onKill: (x: number, y: number, orbValue: number) => void,
  ): boolean {
    if (!enemy.active) return false;
    enemy.hp -= amount;
    enemy.flashMs = 90;
    enemy.body.setFillStyle(0xffffff, 1);

    if (enemy.hp <= 0) {
      const kx = enemy.x;
      const ky = enemy.y;
      const orb = enemy.def.orbDrop;
      this.deactivate(enemy);
      onKill(kx, ky, orb);
      return true;
    }

    const kbScale = enemy.def.isElite ? 0.35 : 1;
    if (knockbackDist > 0 && enemy.aiState === 'chase') {
      const moved = applyKnockback(enemy.x, enemy.y, fromX, fromY, knockbackDist * kbScale, enemy.radius, ARENA);
      enemy.x = moved.x;
      enemy.y = moved.y;
    }
    this.syncEnemyVisuals(enemy);
    return false;
  }

  update(dtMs: number, dt: number, px: number, py: number, playerRadius: number): EnemyTickResult {
    let contactDamage = 0;
    this.grid.clear();

    for (let i = this.activeList.length - 1; i >= 0; i--) {
      const e = this.activeList[i];
      if (!e.active) {
        this.activeList.splice(i, 1);
        continue;
      }
      if (e.flashMs > 0) {
        e.flashMs -= dtMs;
        if (e.flashMs <= 0) e.body.setFillStyle(e.def.color, 1);
      }

      this.stepEnemyAi(e, dtMs, dt, px, py);
      this.syncEnemyVisuals(e);
      this.grid.insert(e);

      const hitR = e.radius + playerRadius;
      if (distanceSq(e.x, e.y, px, py) <= hitR * hitR) {
        contactDamage = Math.max(contactDamage, e.def.contactDamage);
      }
    }

    const bulletDamage = this.aux.updateBullets(dt, px, py, playerRadius);
    return { contactDamage, bulletDamage };
  }

  clearAll(): void {
    for (const e of this.pool) {
      if (e.active) this.deactivate(e);
    }
    this.activeList.length = 0;
    this.grid.clear();
    this.aux.clearAll();
  }

  private stepEnemyAi(e: EnemyInstance, dtMs: number, dt: number, px: number, py: number): void {
    if (e.kind === 'charger_elite') {
      this.stepCharger(e, dtMs, dt, px, py);
      return;
    }

    const dx = px - e.x;
    const dy = py - e.y;
    const dist = Math.hypot(dx, dy);

    if (e.kind === 'shooter') {
      e.aiTimerMs += dtMs;
      if (dist > 220 && dist > 1) {
        const next = clampToArena(e.x + (dx / dist) * e.def.speed * dt, e.y + (dy / dist) * e.def.speed * dt, e.radius, ARENA);
        e.x = next.x;
        e.y = next.y;
      }
      if (e.aiTimerMs >= (e.def.shootCooldownMs ?? 2500) && dist > 1) {
        e.aiTimerMs = 0;
        this.aux.spawnBullet(
          e.x,
          e.y,
          dx / dist,
          dy / dist,
          e.def.bulletSpeed ?? 185,
          e.def.bulletRadius ?? 7,
          e.def.bulletDamage ?? 12,
        );
      }
      return;
    }

    if (dist > 1) {
      const next = clampToArena(e.x + (dx / dist) * e.def.speed * dt, e.y + (dy / dist) * e.def.speed * dt, e.radius, ARENA);
      e.x = next.x;
      e.y = next.y;
    }
  }

  private stepCharger(e: EnemyInstance, dtMs: number, dt: number, px: number, py: number): void {
    const def = e.def;
    if (e.aiState === 'chase') {
      e.aiTimerMs += dtMs;
      const dx = px - e.x;
      const dy = py - e.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) {
        const next = clampToArena(e.x + (dx / dist) * def.speed * dt, e.y + (dy / dist) * def.speed * dt, e.radius, ARENA);
        e.x = next.x;
        e.y = next.y;
      }
      const maxRange = (def.chargeDistance ?? 280) + 40;
      if (e.aiTimerMs >= (def.chargeCooldownMs ?? 3600) && dist <= maxRange && dist > 1) {
        e.aiState = 'telegraph';
        e.aiTimerMs = 0;
        e.chargeDirX = dx / dist;
        e.chargeDirY = dy / dist;
        e.telegraph = this.aux.acquireTelegraph(
          e.x,
          e.y,
          e.chargeDirX,
          e.chargeDirY,
          def.chargeDistance ?? 280,
          def.chargeWidth ?? 44,
          e.radius,
        );
      }
      return;
    }

    if (e.aiState === 'telegraph') {
      e.aiTimerMs += dtMs;
      if (e.aiTimerMs >= (def.telegraphMs ?? 700)) {
        this.aux.releaseTelegraph(e.telegraph);
        e.telegraph = null;
        e.aiState = 'charge';
        e.aiTimerMs = 0;
        e.chargeLeft = def.chargeDistance ?? 280;
      }
      return;
    }

    const step = Math.min(e.chargeLeft, (def.chargeSpeed ?? 540) * dt);
    const next = clampToArena(e.x + e.chargeDirX * step, e.y + e.chargeDirY * step, e.radius, ARENA);
    e.x = next.x;
    e.y = next.y;
    e.chargeLeft -= step;
    if (e.chargeLeft <= 0) {
      e.aiState = 'chase';
      e.aiTimerMs = 0;
    }
  }

  private syncEnemyVisuals(e: EnemyInstance): void {
    e.body.setPosition(e.x, e.y);
    this.syncHpBar(e);
  }

  private syncHpBar(e: EnemyInstance): void {
    const ratio = Math.max(0, e.hp / e.maxHp);
    const barW = e.radius * 2;
    const y = e.y - e.radius - 8;
    e.hpBg.setPosition(e.x, y).setSize(barW, 4).setVisible(true);
    e.hpFill.setPosition(e.x - (barW * (1 - ratio)) / 2, y).setSize(Math.max(1, barW * ratio), 4).setVisible(true);
  }

  private deactivate(e: EnemyInstance): void {
    this.aux.releaseTelegraph(e.telegraph);
    e.telegraph = null;
    e.active = false;
    e.body.setVisible(false);
    e.hpBg.setVisible(false);
    e.hpFill.setVisible(false);
  }
}
