// 敌人对象池、空间网格、异常状态、优先级索敌与弹幕治理接口

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { ENEMY_DEFS } from '../data/waves';
import type { EnemyDef, EnemyKind } from '../data/types';
import { clampToArena } from '../systems/arena';
import { createEnemyStatus, resetEnemyStatus, stepEnemyStatus, type EnemyStatus } from '../systems/enemyStatus';
import { computeKnockbackVelocity, decayVelocity } from '../systems/juice';
import type { Rng } from '../systems/rng';
import { SpatialGrid } from '../systems/spatialGrid';
import { createSpring, pullSpring, stepSpring, type SpringState } from '../systems/spring';
import { findNearest } from '../systems/targeting';
import { distanceSq } from '../systems/vec';
import { EnemyAux, type ReflectedBulletSeed, type TelegraphHandle } from './EnemyAux';

export interface EnemyInstance {
  readonly id: number;
  active: boolean;
  kind: EnemyKind;
  def: EnemyDef;
  x: number;
  y: number;
  kbVx: number;
  kbVy: number;
  hp: number;
  maxHp: number;
  radius: number;
  flashMs: number;
  scaleSpring: SpringState;
  readonly status: EnemyStatus;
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

export type EnemyKillCallback = (
  x: number,
  y: number,
  orbValue: number,
  colorHex: number,
  isElite: boolean,
  wasBurning: boolean,
) => void;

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
        kbVx: 0,
        kbVy: 0,
        hp: 0,
        maxHp: 1,
        radius: 14,
        flashMs: 0,
        scaleSpring: createSpring(1, 240, 14),
        status: createEnemyStatus(),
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

  get active(): readonly EnemyInstance[] { return this.activeList; }
  get count(): number { return this.activeList.length + this.aux.pendingSpawns; }

  spawn(kind: EnemyKind, hpMultiplier: number, rng: Rng): boolean {
    if (this.count >= LIMITS.maxEnemies) return false;
    const def = ENEMY_DEFS[kind];
    const pad = def.radius + 12;
    const edge = Math.floor(rng() * 4);
    let x = ARENA.centerX;
    let y = ARENA.centerY;
    if (edge === 0) { x = ARENA.left + pad + rng() * (ARENA.width - pad * 2); y = ARENA.top + pad; }
    else if (edge === 1) { x = ARENA.left + pad + rng() * (ARENA.width - pad * 2); y = ARENA.bottom - pad; }
    else if (edge === 2) { x = ARENA.left + pad; y = ARENA.top + pad + rng() * (ARENA.height - pad * 2); }
    else { x = ARENA.right - pad; y = ARENA.top + pad + rng() * (ARENA.height - pad * 2); }
    return this.aux.queueSpawn(kind, hpMultiplier, x, y) || this.materialize(kind, hpMultiplier, x, y);
  }

  queryCircle(cx: number, cy: number, radius: number): EnemyInstance[] {
    const candidates = this.grid.queryRadius(cx, cy, radius + 30, this.queryScratch);
    const hits: EnemyInstance[] = [];
    for (const enemy of candidates) {
      if (enemy.active && distanceSq(cx, cy, enemy.x, enemy.y) <= (radius + enemy.radius) ** 2) hits.push(enemy);
    }
    return hits;
  }

  /** 按功法定位筛选高价值目标（天罚优先远程/最高血，御剑优先精英/肉盾） */
  findPriorityTarget(
    px: number,
    py: number,
    maxRange: number,
    mode: 'shooter_first' | 'elite_or_tank',
  ): EnemyInstance | null {
    const r2 = maxRange * maxRange;
    let best: EnemyInstance | null = null;
    let bestScore = -1;
    for (const e of this.activeList) {
      if (!e.active || distanceSq(px, py, e.x, e.y) > r2) continue;
      let score = e.hp;
      if (mode === 'shooter_first' && e.kind === 'shooter') score += 100_000;
      if (mode === 'elite_or_tank' && (e.def.isElite || e.kind === 'tank')) score += 100_000;
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best ?? findNearest(px, py, this.activeList, maxRange);
  }

  clearBulletsInRadius(cx: number, cy: number, radius: number): number {
    return this.aux.clearBulletsInRadius(cx, cy, radius);
  }

  clearBulletsInSector(px: number, py: number, angle: number, arcRad: number, range: number, reflectedOut?: ReflectedBulletSeed[]): number {
    return this.aux.clearBulletsInSector(px, py, angle, arcRad, range, reflectedOut);
  }

  slowBulletsInRadius(cx: number, cy: number, radius: number, factor: number, ms: number): void {
    this.aux.slowBulletsInRadius(cx, cy, radius, factor, ms);
  }

  findNearestBullet(px: number, py: number, maxRange: number): { x: number; y: number } | null {
    return this.aux.findNearestBullet(px, py, maxRange);
  }

  damage(
    enemy: EnemyInstance,
    amount: number,
    fromX: number,
    fromY: number,
    knockbackImpulse: number,
    onKill: EnemyKillCallback,
    slowedBonus = 0,
  ): boolean {
    if (!enemy.active) return false;
    const isSlowed = enemy.status.slowMs > 0 || enemy.status.freezeMs > 0;
    const vulnMul = enemy.status.vulnMs > 0 ? 1.3 : 1;
    const finalDamage = Math.max(1, Math.round(amount * vulnMul * (isSlowed ? 1 + slowedBonus : 1)));
    enemy.hp -= finalDamage;
    enemy.flashMs = 95;
    enemy.body.setFillStyle(0xffffff, 1);
    pullSpring(enemy.scaleSpring, 0.42);

    if (enemy.hp <= 0) {
      this.killEnemy(enemy, onKill);
      return true;
    }

    const kbScale = enemy.def.knockbackResist ?? (enemy.def.isElite ? 0.35 : 1);
    if (knockbackImpulse > 0 && enemy.aiState === 'chase') {
      const v = computeKnockbackVelocity(enemy.x, enemy.y, fromX, fromY, knockbackImpulse * kbScale);
      enemy.kbVx += v.x;
      enemy.kbVy += v.y;
    }
    this.syncEnemyVisuals(enemy);
    return false;
  }

  update(
    dtMs: number,
    dt: number,
    px: number,
    py: number,
    playerRadius: number,
    onKill?: EnemyKillCallback,
  ): EnemyTickResult {
    for (const ready of this.aux.stepSpawnMarkers(dtMs)) {
      this.materialize(ready.kind, ready.hpMultiplier, ready.x, ready.y);
    }

    let contactDamage = 0;
    this.grid.clear();

    for (let i = this.activeList.length - 1; i >= 0; i--) {
      const e = this.activeList[i];
      if (!e.active) { this.activeList.splice(i, 1); continue; }

      const tick = stepEnemyStatus(e.status, dtMs);
      if (tick.burnDamage > 0) {
        e.hp -= tick.burnDamage;
        if (e.hp <= 0) {
          this.killEnemy(e, onKill ?? (() => {}));
          if (this.activeList[i] === e) this.activeList.splice(i, 1);
          continue;
        }
      }

      if (e.flashMs > 0) e.flashMs -= dtMs;
      if (e.flashMs <= 0) {
        const stroke = this.statusStroke(e);
        e.body.setFillStyle(e.def.color, 1).setStrokeStyle(stroke.w, stroke.c, 1);
      }

      if (e.kbVx !== 0 || e.kbVy !== 0) {
        const slid = clampToArena(e.x + e.kbVx * dt, e.y + e.kbVy * dt, e.radius, ARENA);
        e.x = slid.x;
        e.y = slid.y;
        const decayed = decayVelocity(e.kbVx, e.kbVy, 10, dt);
        e.kbVx = decayed.x;
        e.kbVy = decayed.y;
      }

      if (!tick.isImmobilized) this.stepEnemyAi(e, dtMs, dt, px, py, tick.moveScale);
      e.body.setScale(Math.max(0.45, stepSpring(e.scaleSpring, dt)));
      this.syncEnemyVisuals(e);
      this.grid.insert(e);

      const hitR = e.radius + playerRadius;
      if (distanceSq(e.x, e.y, px, py) <= hitR * hitR) {
        contactDamage = Math.max(contactDamage, e.def.contactDamage);
      }
    }

    const bulletDamage = this.aux.updateBullets(dtMs, dt, px, py, playerRadius);
    return { contactDamage, bulletDamage };
  }

  clearAll(): void {
    for (const e of this.pool) if (e.active) this.deactivate(e);
    this.activeList.length = 0;
    this.grid.clear();
    this.aux.clearAll();
  }

  private killEnemy(enemy: EnemyInstance, onKill: EnemyKillCallback): void {
    const kx = enemy.x;
    const ky = enemy.y;
    const orb = enemy.def.orbDrop;
    const color = enemy.def.color;
    const isElite = enemy.def.isElite;
    const wasBurning = enemy.status.burnMs > 0;
    this.deactivate(enemy);
    onKill(kx, ky, orb, color, isElite, wasBurning);
  }

  private statusStroke(e: EnemyInstance): { w: number; c: number } {
    if (e.status.freezeMs > 0) return { w: 3, c: 0x67e8f9 };
    if (e.status.rootMs > 0) return { w: 3, c: 0xc084fc };
    if (e.status.burnMs > 0) return { w: 2.5, c: 0xf97316 };
    if (e.status.slowMs > 0) return { w: 2.5, c: 0x7dd3fc };
    return { w: e.def.isElite ? 3 : 1.5, c: e.def.isElite ? 0xfef08a : 0x0f172a };
  }

  private materialize(kind: EnemyKind, hpMultiplier: number, x: number, y: number): boolean {
    const slot = this.pool.find((e) => !e.active);
    if (!slot) return false;
    const def = ENEMY_DEFS[kind];
    slot.active = true;
    slot.kind = kind;
    slot.def = def;
    slot.x = x;
    slot.y = y;
    slot.kbVx = 0;
    slot.kbVy = 0;
    slot.maxHp = Math.max(1, Math.round(def.hp * hpMultiplier));
    slot.hp = slot.maxHp;
    slot.radius = def.radius;
    slot.flashMs = 0;
    slot.scaleSpring = createSpring(1, 240, 14);
    pullSpring(slot.scaleSpring, -0.55);
    resetEnemyStatus(slot.status);
    slot.aiState = 'chase';
    slot.aiTimerMs = def.initialAiTimerMs ?? 0;
    slot.chargeLeft = 0;
    slot.telegraph = null;

    slot.body
      .setPosition(x, y)
      .setRadius(def.radius)
      .setScale(slot.scaleSpring.x)
      .setFillStyle(def.color, 1)
      .setStrokeStyle(def.isElite ? 3 : 1.5, def.isElite ? 0xfef08a : 0x0f172a, 1)
      .setVisible(true);
    this.syncHpBar(slot);
    this.activeList.push(slot);
    return true;
  }

  private stepEnemyAi(e: EnemyInstance, dtMs: number, dt: number, px: number, py: number, moveScale: number): void {
    if (e.kind === 'charger_elite') {
      this.stepCharger(e, dtMs, dt, px, py, moveScale);
      return;
    }
    const dx = px - e.x;
    const dy = py - e.y;
    const dist = Math.hypot(dx, dy);
    if (e.kind === 'shooter') {
      e.aiTimerMs += dtMs;
      if (dist > 220 && dist > 1) {
        const next = clampToArena(e.x + (dx / dist) * e.def.speed * moveScale * dt, e.y + (dy / dist) * e.def.speed * moveScale * dt, e.radius, ARENA);
        e.x = next.x; e.y = next.y;
      }
      if (e.aiTimerMs >= (e.def.shootCooldownMs ?? 2500) && dist > 1) {
        e.aiTimerMs = 0;
        this.aux.spawnBullet(e.x, e.y, dx / dist, dy / dist, e.def.bulletSpeed ?? 185, e.def.bulletRadius ?? 7, e.def.bulletDamage ?? 12);
      }
      return;
    }
    if (dist > 1) {
      const next = clampToArena(e.x + (dx / dist) * e.def.speed * moveScale * dt, e.y + (dy / dist) * e.def.speed * moveScale * dt, e.radius, ARENA);
      e.x = next.x; e.y = next.y;
    }
  }

  private stepCharger(e: EnemyInstance, dtMs: number, dt: number, px: number, py: number, moveScale: number): void {
    const def = e.def;
    if (e.aiState === 'chase') {
      e.aiTimerMs += dtMs;
      const dx = px - e.x;
      const dy = py - e.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) {
        const next = clampToArena(e.x + (dx / dist) * def.speed * moveScale * dt, e.y + (dy / dist) * def.speed * moveScale * dt, e.radius, ARENA);
        e.x = next.x; e.y = next.y;
      }
      const triggerRange = def.chargeTriggerRange ?? (def.chargeDistance ?? 280) + 40;
      if (e.aiTimerMs >= (def.chargeCooldownMs ?? 3200) && dist <= triggerRange && dist > 1) {
        e.aiState = 'telegraph';
        e.aiTimerMs = 0;
        e.chargeDirX = dx / dist;
        e.chargeDirY = dy / dist;
        e.telegraph = this.aux.acquireTelegraph(e.x, e.y, e.chargeDirX, e.chargeDirY, def.chargeDistance ?? 280, def.chargeWidth ?? 44, e.radius);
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
    e.x = next.x; e.y = next.y;
    e.chargeLeft -= step;
    if (e.chargeLeft <= 0) { e.aiState = 'chase'; e.aiTimerMs = 0; }
  }

  private syncEnemyVisuals(e: EnemyInstance): void { e.body.setPosition(e.x, e.y); this.syncHpBar(e); }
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
