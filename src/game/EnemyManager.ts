// v2.0 敌人对象池、空间网格、分裂怪/瞬移精英/Boss、撞壁与敌间碰撞事件

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import type { BossHudInfo, EnemyDef, EnemyKind } from '../data/types';
import { ENEMY_DEFS } from '../data/wavesData';
import { VFX_BY_ID } from '../data/vfxCatalog';
import { clampToArena } from '../systems/arena';
import { createBossRuntime, resetBossRuntime, type BossAiState, type BossRuntimeData } from '../systems/bossLogic';
import { createTribulationRuntime, resetTribulationRuntime, type TribulationBossRuntime } from '../systems/tribulationBoss';
import { applyWardenDamageReduction, BOMBER_DEFAULTS, isBuffedByWardenAura, resolveWardenAuraModifiers } from '../systems/enemyMechanics';
import { applySlow, createEnemyStatus, resetEnemyStatus, stepEnemyStatus, type EnemyStatus } from '../systems/enemyStatus';
import { computeKnockbackVelocity, decayVelocity } from '../systems/juice';
import type { Rng } from '../systems/rng';
import { SpatialGrid } from '../systems/spatialGrid';
import { createSpring, pullSpring, stepSpring, type SpringState } from '../systems/spring';
import { findNearest } from '../systems/targeting';
import { distanceSq } from '../systems/vec';
import { EnemyAux, type ReflectedBulletSeed, type TelegraphHandle } from './EnemyAux';
import { EnemyMechanicsView, stepEnemyBehavior } from './EnemyMechanicsView';
import { applySpriteVfx } from './PixelVfxManager';
import { collectBossHudInfo, getBossSpawnPosition, handleBossDeathEffects, TribulationBossView } from './TribulationBossView';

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
  collideCdMs: number;
  bonusOrbDroppedThisWave: boolean;
  wardenBuffed: boolean;
  scaleSpring: SpringState;
  readonly status: EnemyStatus;
  aiState: BossAiState;
  aiTimerMs: number;
  chargeDirX: number;
  chargeDirY: number;
  chargeLeft: number;
  teleportTargetX: number;
  teleportTargetY: number;
  readonly boss: BossRuntimeData;
  readonly trib: TribulationBossRuntime;
  telegraph: TelegraphHandle | null;
  readonly body: Phaser.GameObjects.Arc;
  readonly rodMark: Phaser.GameObjects.Sprite;
  readonly hpBg: Phaser.GameObjects.Rectangle;
  readonly hpFill: Phaser.GameObjects.Rectangle;
}

export interface EnemyTickResult {
  readonly contactDamage: number;
  readonly bulletDamage: number;
}

export type EnemyKillCallback = (
  x: number, y: number, orbValue: number, colorHex: number, isElite: boolean, wasBurning: boolean, enemy: EnemyInstance,
) => void;

export interface EnemyUpdateCallbacks {
  readonly onKill: EnemyKillCallback;
  readonly onWallHit?: (enemy: EnemyInstance) => void;
  readonly onEnemyCollide?: (a: EnemyInstance, b: EnemyInstance) => void;
  readonly onBossPhase2?: (x: number, y: number) => void;
  readonly onBomberExplode?: (x: number, y: number, radius: number) => void;
}

export class EnemyManager {
  private readonly pool: EnemyInstance[] = [];
  private readonly activeList: EnemyInstance[] = [];
  private readonly grid = new SpatialGrid<EnemyInstance>(LIMITS.spatialGridCellSize);
  private readonly queryScratch: EnemyInstance[] = [];
  private readonly aux: EnemyAux;
  private readonly mechanics: EnemyMechanicsView;
  private readonly tribView: TribulationBossView;

  constructor(scene: Phaser.Scene) {
    this.aux = new EnemyAux(scene);
    this.mechanics = new EnemyMechanicsView(scene);
    this.tribView = new TribulationBossView(scene);
    for (let i = 0; i < LIMITS.maxEnemies; i++) {
      const body = scene.add.circle(0, 0, 14, 0x94a3b8, 1).setDepth(DEPTH.entities).setVisible(false);
      const rodMark = scene.add.sprite(0, 0, VFX_BY_ID.fx_lightning_rod.key, 0).setScale(0.7).setDepth(DEPTH.entities + 1).setVisible(false);
      const hpBg = scene.add.rectangle(0, 0, 28, 4, 0x0f172a, 0.9).setDepth(DEPTH.entities).setVisible(false);
      const hpFill = scene.add.rectangle(0, 0, 28, 4, 0xef4444, 1).setDepth(DEPTH.entities).setVisible(false);
      this.pool.push({
        id: i + 1, active: false, kind: 'grunt', def: ENEMY_DEFS.grunt,
        x: 0, y: 0, kbVx: 0, kbVy: 0, hp: 0, maxHp: 1, radius: 14,
        flashMs: 0, collideCdMs: 0, bonusOrbDroppedThisWave: false, wardenBuffed: false,
        scaleSpring: createSpring(1, 240, 14), status: createEnemyStatus(),
        aiState: 'chase', aiTimerMs: 0, chargeDirX: 1, chargeDirY: 0, chargeLeft: 0,
        teleportTargetX: 0, teleportTargetY: 0, boss: createBossRuntime(), trib: createTribulationRuntime(),
        telegraph: null, body, rodMark, hpBg, hpFill,
      });
    }
  }

  get active(): readonly EnemyInstance[] { return this.activeList; }
  get count(): number { return this.activeList.length + this.aux.pendingSpawns; }

  spawn(kind: EnemyKind, hpMultiplier: number, rng: Rng, greedyHpMul = 1): boolean {
    if (this.count >= LIMITS.maxEnemies) return false;
    const def = ENEMY_DEFS[kind];
    const pad = def.radius + 14;
    const edge = Math.floor(rng() * 4);
    let x = ARENA.centerX;
    let y = ARENA.centerY;
    if (def.isBoss) {
      const pos = getBossSpawnPosition(kind);
      return this.materialize(kind, 1, pos.x, pos.y);
    }
    if (edge === 0) { x = ARENA.left + pad + rng() * (ARENA.width - pad * 2); y = ARENA.top + pad; }
    else if (edge === 1) { x = ARENA.left + pad + rng() * (ARENA.width - pad * 2); y = ARENA.bottom - pad; }
    else if (edge === 2) { x = ARENA.left + pad; y = ARENA.top + pad + rng() * (ARENA.height - pad * 2); }
    else { x = ARENA.right - pad; y = ARENA.top + pad + rng() * (ARENA.height - pad * 2); }
    return this.aux.queueSpawn(kind, hpMultiplier * greedyHpMul, x, y) || this.materialize(kind, hpMultiplier * greedyHpMul, x, y);
  }

  spawnAt(kind: EnemyKind, hpMultiplier: number, x: number, y: number, greedyHpMul = 1): boolean {
    if (this.count >= LIMITS.maxEnemies) return false;
    const pos = clampToArena(x, y, ENEMY_DEFS[kind].radius + 8, ARENA);
    return this.aux.queueSpawn(kind, hpMultiplier * greedyHpMul, pos.x, pos.y) || this.materialize(kind, hpMultiplier * greedyHpMul, pos.x, pos.y);
  }

  queryCircle(cx: number, cy: number, radius: number): EnemyInstance[] {
    const candidates = this.grid.queryRadius(cx, cy, radius + 38, this.queryScratch);
    const hits: EnemyInstance[] = [];
    for (const e of candidates) {
      if (e.active && distanceSq(cx, cy, e.x, e.y) <= (radius + e.radius) ** 2) hits.push(e);
    }
    return hits;
  }

  findPriorityTarget(px: number, py: number, maxRange: number, mode: 'shooter_first' | 'elite_or_tank' | 'lowest_hp' | 'highest_hp'): EnemyInstance | null {
    const r2 = maxRange * maxRange;
    let best: EnemyInstance | null = null;
    let bestScore = mode === 'lowest_hp' ? Number.POSITIVE_INFINITY : -1;
    for (const e of this.activeList) {
      if (!e.active || distanceSq(px, py, e.x, e.y) > r2) continue;
      if (mode === 'lowest_hp') {
        const s = e.hp - (e.status.lightningRodMs > 0 ? 100_000 : 0);
        if (s < bestScore) { bestScore = s; best = e; }
      } else if (mode === 'highest_hp') {
        if (e.hp > bestScore) { bestScore = e.hp; best = e; }
      } else {
        let s = e.hp;
        if (mode === 'shooter_first' && (e.kind === 'shooter' || e.kind === 'tri_shooter' || e.kind === 'teleporter_elite')) s += 100_000;
        if (mode === 'elite_or_tank' && (e.def.isElite || e.kind === 'tank' || e.kind === 'warden')) s += 100_000;
        if (s > bestScore) { bestScore = s; best = e; }
      }
    }
    return best ?? findNearest(px, py, this.activeList, maxRange);
  }

  getActiveTelegraphOrigins(out: { x: number; y: number }[]): { x: number; y: number }[] { return this.aux.getActiveTelegraphOrigins(out); }
  clearBulletsInRadius(cx: number, cy: number, radius: number): number { return this.aux.clearBulletsInRadius(cx, cy, radius); }
  consumeFirstBulletInRadius(cx: number, cy: number, radius: number): boolean { return this.aux.consumeFirstBulletInRadius(cx, cy, radius); }
  clearBulletsInSector(px: number, py: number, angle: number, arcRad: number, range: number, reflectedOut?: ReflectedBulletSeed[]): number {
    return this.aux.clearBulletsInSector(px, py, angle, arcRad, range, reflectedOut);
  }
  findDensestBulletAngle(px: number, py: number, range: number, arcRad: number): number | null { return this.aux.findDensestBulletAngle(px, py, range, arcRad); }
  slowBulletsInRadius(cx: number, cy: number, radius: number, factor: number, ms: number): void { this.aux.slowBulletsInRadius(cx, cy, radius, factor, ms); }
  findNearestBullet(px: number, py: number, maxRange: number): { x: number; y: number } | null { return this.aux.findNearestBullet(px, py, maxRange); }
  get activeBulletCount(): number { return this.aux.activeBulletCount; }
  clearAllBullets(): number { return this.aux.clearAllBullets(); }
  applyGlobalSlow(factor: number, durationMs: number): void { for (const e of this.activeList) if (e.active) applySlow(e.status, factor, durationMs); }
  getBossStatus(): BossHudInfo | null { return collectBossHudInfo(this.activeList); }
  damageBossForDebug(amount: number, onKill: EnemyKillCallback, kind?: EnemyKind): boolean {
    const b = this.activeList.find((e) => e.active && e.def.isBoss && (!kind || e.kind === kind));
    return b ? this.damage(b, amount, b.x, b.y, 0, onKill, false, false) : false;
  }

  damage(
    enemy: EnemyInstance,
    amount: number,
    fromX: number,
    fromY: number,
    knockbackImpulse: number,
    onKill: EnemyKillCallback,
    isProjectile = false,
    allowShare = true,
  ): boolean {
    if (!enemy.active) return false;
    const armorMul = isProjectile && enemy.status.armorBreakStacks > 0 ? 1 + enemy.status.armorBreakStacks * 0.08 : 1;
    const finalDamage = applyWardenDamageReduction(amount * armorMul, isBuffedByWardenAura(enemy, this.activeList));
    enemy.hp -= finalDamage;
    enemy.flashMs = 95;
    enemy.body.setFillStyle(0xffffff, 1);
    pullSpring(enemy.scaleSpring, 0.42);

    if (allowShare && enemy.status.shareDmgMs > 0 && enemy.status.shareGroupId > 0) {
      const shareAmt = Math.max(1, Math.round(finalDamage * 0.25));
      for (const other of this.activeList) {
        if (other.active && other.id !== enemy.id && other.status.shareGroupId === enemy.status.shareGroupId && other.status.shareDmgMs > 0) {
          this.damage(other, shareAmt, fromX, fromY, 0, onKill, false, false);
        }
      }
    }

    if (enemy.hp <= 0) { this.killEnemy(enemy, onKill); return true; }

    const rawResist = enemy.status.craterNoResistMs > 0 ? 1 : (enemy.def.knockbackResist ?? (enemy.def.isElite ? 0.35 : 1));
    if (knockbackImpulse > 0 && rawResist > 0 && enemy.aiState === 'chase' && enemy.trib.state === 'chase') {
      const v = computeKnockbackVelocity(enemy.x, enemy.y, fromX, fromY, knockbackImpulse * rawResist);
      enemy.kbVx += v.x; enemy.kbVy += v.y;
    }
    this.syncEnemyVisuals(enemy);
    return false;
  }

  update(
    dtMs: number, dt: number, px: number, py: number, playerRadius: number, spiritPower: number,
    greedySpeedMul: number, waveSpeedMul: number, waveDmgMul: number, cb: EnemyUpdateCallbacks,
  ): EnemyTickResult {
    for (const ready of this.aux.stepSpawnMarkers(dtMs)) {
      this.materialize(ready.kind, ready.hpMultiplier, ready.x, ready.y);
    }

    let contactDamage = 0;
    let beamDamage = 0;
    this.grid.clear();

    for (let i = this.activeList.length - 1; i >= 0; i--) {
      const e = this.activeList[i];
      if (!e.active) { this.activeList.splice(i, 1); continue; }
      if (e.collideCdMs > 0) e.collideCdMs = Math.max(0, e.collideCdMs - dtMs);

      const tick = stepEnemyStatus(e.status, dtMs);
      if (tick.burnTickCount > 0) {
        const burnDmg = Math.max(1, Math.round(spiritPower * 0.25 * tick.burnStacksSnapshot * tick.burnTickCount));
        e.hp -= burnDmg;
        if (e.hp <= 0) {
          this.killEnemy(e, cb.onKill);
          if (this.activeList[i] === e) this.activeList.splice(i, 1);
          continue;
        }
      }

      const aura = resolveWardenAuraModifiers(e, this.activeList);
      e.wardenBuffed = aura.buffed;
      if (e.flashMs > 0) e.flashMs -= dtMs;
      if (e.flashMs <= 0) {
        const stroke = this.statusStroke(e);
        e.body.setFillStyle(e.def.color, 1).setStrokeStyle(stroke.w, stroke.c, 1);
      }

      if (e.kbVx !== 0 || e.kbVy !== 0) {
        const rawX = e.x + e.kbVx * dt;
        const rawY = e.y + e.kbVy * dt;
        const slid = clampToArena(rawX, rawY, e.radius, ARENA);
        const hitWall = Math.abs(slid.x - rawX) > 0.5 || Math.abs(slid.y - rawY) > 0.5;
        e.x = slid.x; e.y = slid.y;
        if (hitWall && Math.hypot(e.kbVx, e.kbVy) >= 120) {
          cb.onWallHit?.(e);
        }
        const decayed = decayVelocity(e.kbVx, e.kbVy, 10, dt);
        e.kbVx = decayed.x; e.kbVy = decayed.y;
      }

      let bomberDetonated = false;
      if (!tick.isImmobilized) {
        const effWaveSpd = e.def.isBoss ? 1 : waveSpeedMul;
        const ai = stepEnemyBehavior(e, dtMs, dt, px, py, playerRadius, tick.moveScale * greedySpeedMul * effWaveSpd * aura.speedMul, waveDmgMul, this.aux, this.mechanics, this.tribView, this.count, cb.onBossPhase2, cb.onBomberExplode);
        beamDamage += ai.beamHitDamage;
        bomberDetonated = ai.bomberDetonated;
      }
      if (bomberDetonated) {
        this.deactivate(e);
        this.activeList.splice(i, 1);
        continue;
      }
      e.body.setScale(Math.max(0.45, stepSpring(e.scaleSpring, dt)));
      this.syncEnemyVisuals(e);
      this.grid.insert(e);

      if (Math.hypot(e.kbVx, e.kbVy) >= 140 && e.collideCdMs <= 0) {
        const near = this.grid.queryRadius(e.x, e.y, e.radius + 24, this.queryScratch);
        for (const other of near) {
          if (!other.active || other.id === e.id || other.collideCdMs > 0) continue;
          const rSum = e.radius + other.radius;
          if (distanceSq(e.x, e.y, other.x, other.y) <= rSum * rSum) {
            e.collideCdMs = 240; other.collideCdMs = 240;
            cb.onEnemyCollide?.(e, other);
            break;
          }
        }
      }

      const hitR = e.radius + playerRadius;
      if (distanceSq(e.x, e.y, px, py) <= hitR * hitR) {
        const dmg = e.def.isBoss ? e.def.contactDamage : Math.round(e.def.contactDamage * waveDmgMul);
        contactDamage = Math.max(contactDamage, dmg);
      }
    }

    this.mechanics.renderWardenAuras(this.activeList);
    this.tribView.updatePillars(dtMs, this.aux);
    const boomDamage = this.mechanics.updateBomberHazards(dtMs, px, py, playerRadius, waveDmgMul, this.aux, cb.onBomberExplode);
    const bulletDamage = this.aux.updateBullets(dtMs, dt, px, py, playerRadius) + beamDamage + boomDamage;
    return { contactDamage, bulletDamage };
  }

  clearAll(): void {
    for (const e of this.pool) if (e.active) this.deactivate(e);
    this.activeList.length = 0; this.grid.clear(); this.aux.clearAll(); this.mechanics.clear(this.aux); this.tribView.clearPillars();
  }

  private killEnemy(enemy: EnemyInstance, onKill: EnemyKillCallback): void {
    const { x: kx, y: ky } = enemy;
    const def = enemy.def;
    const wasBurning = enemy.status.burnStacks > 0;
    const snap = enemy;
    this.deactivate(enemy);
    if (def.isBoss) handleBossDeathEffects(enemy, this.activeList, this.tribView);
    if (def.kind === 'bomber') {
      this.mechanics.armBomberHazard(kx, ky, def.explodeRadius ?? BOMBER_DEFAULTS.explodeRadius, def.explodeDamage ?? BOMBER_DEFAULTS.explodeDamage, def.telegraphMs ?? BOMBER_DEFAULTS.telegraphMs, this.aux);
    }
    if (def.splitCount && def.splitCount > 0) {
      for (let i = 0; i < def.splitCount; i++) {
        const ox = i === 0 ? -18 : 18;
        const clamped = clampToArena(kx + ox, ky, 10, ARENA);
        this.materialize('split_mini', 1, clamped.x, clamped.y);
      }
    }
    onKill(kx, ky, def.orbDrop, def.color, def.isElite, wasBurning, snap);
  }

  private statusStroke(e: EnemyInstance): { w: number; c: number } {
    if (e.status.stunMs > 0 || e.trib.state === 'stunned') return { w: 4, c: 0xfacc15 };
    if (e.def.isBoss && (e.boss.phase === 2 || e.trib.enraged)) return { w: 4, c: 0xfbbf24 };
    if (e.status.rootMs > 0) return { w: 3, c: 0xc084fc };
    if (e.status.burnStacks > 0) return { w: 2.5, c: 0xff7a26 };
    if (e.status.slowMs > 0) return { w: 2.5, c: 0x3cc8f5 };
    if (e.wardenBuffed) return { w: 2.5, c: 0x38bdf8 };
    return { w: e.def.isElite ? 3 : 1.5, c: e.def.isElite ? 0xfef08a : 0x0f172a };
  }

  private materialize(kind: EnemyKind, hpMultiplier: number, x: number, y: number): boolean {
    const slot = this.pool.find((e) => !e.active);
    if (!slot) return false;
    const def = ENEMY_DEFS[kind];
    slot.active = true; slot.kind = kind; slot.def = def; slot.x = x; slot.y = y;
    slot.kbVx = 0; slot.kbVy = 0;
    slot.maxHp = Math.max(1, Math.round(def.hp * hpMultiplier)); slot.hp = slot.maxHp;
    slot.radius = def.radius; slot.flashMs = 0; slot.collideCdMs = 0; slot.bonusOrbDroppedThisWave = false; slot.wardenBuffed = false;
    slot.scaleSpring = createSpring(1, 240, 14); pullSpring(slot.scaleSpring, -0.55);
    resetEnemyStatus(slot.status);
    slot.aiState = 'chase'; slot.aiTimerMs = def.initialAiTimerMs ?? 0;
    slot.chargeLeft = 0; resetBossRuntime(slot.boss); resetTribulationRuntime(slot.trib); slot.telegraph = null;
    slot.body.setPosition(x, y).setRadius(def.radius).setScale(slot.scaleSpring.x).setFillStyle(def.color, 1)
      .setStrokeStyle(def.isElite ? 3 : 1.5, def.isElite ? 0xfef08a : 0x0f172a, 1).setVisible(true);
    applySpriteVfx(slot.rodMark, 'fx_lightning_rod');
    this.syncHpBar(slot);
    this.activeList.push(slot);
    return true;
  }

  private syncEnemyVisuals(e: EnemyInstance): void {
    e.body.setPosition(e.x, e.y);
    e.rodMark.setPosition(e.x, e.y - e.radius - 16).setVisible(e.status.lightningRodMs > 0);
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
    if (e.kind === 'boss_ascension') this.aux.clearBossBeam();
    this.aux.releaseTelegraph(e.telegraph);
    e.telegraph = null; e.active = false; e.wardenBuffed = false;
    e.body.setVisible(false); e.rodMark.setVisible(false); e.hpBg.setVisible(false); e.hpFill.setVisible(false);
  }
}
