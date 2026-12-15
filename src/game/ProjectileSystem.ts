// v2.0 统一投射物池（上限 180，FIFO 优先回收衍生弹幕）：支持折射/泥潭/水清缓/金清弹/P15近身/P16远击

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import { SKILL_MECHANIC_PARAMS } from '../data/skillParams';
import { VFX_BY_ID, type VfxId } from '../data/vfxCatalog';
import { registerBatchEntity } from '../systems/cycle';
import { distanceSq } from '../systems/vec';
import type { XinfaModifiers } from '../systems/xinfa';
import { DUMMY_CAST_TOKEN } from './AttackTypes';
import { applySpriteVfx } from './PixelVfxManager';
import {
  refractProjThroughMirror,
  steerProjToward,
  stepBoomerangReturnProj,
  stepProjFlight,
  stepSwordProj,
  triggerProjExpire,
  type ProjectileSpawn,
  type ProjectileUpdateCtx,
  type ProjSlot,
} from './ProjectileBehaviors';

export type { ProjBehavior, ProjectileSpawn, ProjectileUpdateCtx } from './ProjectileBehaviors';

export class ProjectileSystem {
  private readonly pool: ProjSlot[] = [];
  private readonly activeList: ProjSlot[] = [];

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < LIMITS.maxProjectiles; i++) {
      const visual = scene.add.sprite(0, 0, VFX_BY_ID.proj_qi_blade.key, 0).setDepth(DEPTH.playerVfx).setVisible(false);
      this.pool.push({
        active: false, x: 0, y: 0, originX: 0, originY: 0, vx: 0, vy: 0,
        radius: 6, damage: 10, knockback: 80, lifeMs: 1000, pierceLeft: 0,
        behavior: 'straight', token: DUMMY_CAST_TOKEN, homingTurnRad: 0,
        bouncesLeft: 0, wrapLeft: 0, bounceDmgGain: 0, bounceSpeedGain: 0,
        enemyBouncesLeft: 0, swordPhase: 'out', swordDist: 0, swordMaxDist: 160,
        swordTimerMs: 0, swordOrbitAngle: 0, swordOrbitMs: 0, swordDropScar: false,
        scarTimerMs: 0, healPerCatch: 0, catchedAnyHit: false, fullHpReboundsLeft: 0,
        splitOnHit: 0, burstOnExpire: 0, splashOnExpireRadius: 0, splashOnExpireRatio: 0,
        isLineProj: false, mirrorRefracted: false, mireBoosted: false,
        chillStepDist: 0, hitsDone: 0, absorbed: false, baseScale: 1, spinVisual: false,
        hitIds: new Set(), visual,
      });
    }
  }

  spawn(cfg: ProjectileSpawn, mods: XinfaModifiers, batchCounters?: Map<number, number>): void {
    let slot = this.pool.find((s) => !s.active);
    if (!slot) {
      const derivedIdx = this.activeList.findIndex((s) => s.token.isDerived);
      const evictIdx = derivedIdx >= 0 ? derivedIdx : 0;
      slot = this.activeList.splice(evictIdx, 1)[0];
      if (!slot) return;
      if (slot.token.batchId !== null && batchCounters) {
        const left = (batchCounters.get(slot.token.batchId) ?? 1) - 1;
        if (left <= 0) batchCounters.delete(slot.token.batchId);
        else batchCounters.set(slot.token.batchId, left);
      }
    } else {
      this.activeList.push(slot);
    }

    const lineBonusDmg = cfg.isLineProj ? mods.lineDmgMul : 1;
    const lineBonusSpd = cfg.isLineProj ? mods.lineSpeedMul : 1;
    const wrapFlag = cfg.wrapLeft ?? (mods.wallWrapOnce && cfg.behavior === 'straight' ? PASSIVE_MECHANIC_PARAMS.P10.maxWrapsPerProj : 0);
    const bounceGrant = (cfg.bouncesLeft ?? 0) > 0
      ? (cfg.bouncesLeft ?? 0) + mods.wallBounceBonus
      : (cfg.behavior === 'straight' ? mods.wallBounceNonBouncing : 0);

    slot.active = true;
    slot.x = cfg.x; slot.y = cfg.y; slot.originX = cfg.x; slot.originY = cfg.y;
    slot.vx = cfg.vx * lineBonusSpd; slot.vy = cfg.vy * lineBonusSpd;
    slot.radius = cfg.radius;
    slot.damage = Math.max(1, Math.round(cfg.damage * lineBonusDmg));
    slot.knockback = cfg.knockback; slot.lifeMs = cfg.lifeMs;
    slot.pierceLeft = cfg.pierceLeft + mods.extraPierce;
    slot.behavior = cfg.behavior; slot.token = cfg.token;
    slot.homingTurnRad = cfg.homingTurnRad ?? 0;
    slot.bouncesLeft = Math.min(LIMITS.maxWallTriggersPerProjectile, bounceGrant);
    slot.wrapLeft = wrapFlag; slot.bounceDmgGain = cfg.bounceDmgGain ?? 0; slot.bounceSpeedGain = cfg.bounceSpeedGain ?? 0;
    slot.enemyBouncesLeft = cfg.enemyBouncesLeft ?? 0;
    slot.swordPhase = 'out'; slot.swordDist = 0; slot.swordMaxDist = cfg.swordMaxDist ?? 160;
    slot.swordTimerMs = 0; slot.swordOrbitAngle = Math.atan2(slot.vy, slot.vx);
    slot.swordOrbitMs = cfg.swordOrbitMs ?? 0; slot.swordDropScar = cfg.swordDropScar ?? false; slot.scarTimerMs = 0;
    slot.healPerCatch = cfg.healPerCatch ?? 0; slot.catchedAnyHit = false;
    slot.fullHpReboundsLeft = cfg.fullHpReboundsLeft ?? SKILL_MECHANIC_PARAMS.S13.maxFullHpRebound;
    slot.splitOnHit = cfg.splitOnHit ?? 0; slot.burstOnExpire = cfg.burstOnExpire ?? 0;
    slot.splashOnExpireRadius = cfg.splashOnExpireRadius ?? 0; slot.splashOnExpireRatio = cfg.splashOnExpireRatio ?? 0;
    slot.isLineProj = cfg.isLineProj ?? false; slot.mirrorRefracted = cfg.mirrorRefracted ?? false;
    slot.mireBoosted = false; slot.chillStepDist = 0; slot.hitsDone = 0; slot.absorbed = false;
    slot.hitIds.clear();

    const vfxId = this.pickProjVfxId(cfg);
    slot.spinVisual = cfg.behavior === 'shieldThrow';
    slot.baseScale =
      vfxId === 'proj_flying_sword' ? 1.15
        : vfxId === 'proj_needle' ? 0.95
          : vfxId === 'proj_boomerang' ? 1.05
            : vfxId === 'proj_orb' ? Math.max(0.85, cfg.radius / 10) : Math.max(0.9, cfg.radius / 7.5);
    applySpriteVfx(slot.visual, vfxId, cfg.token.colorHex);
    slot.visual.setScale(slot.baseScale).setPosition(slot.x, slot.y).setRotation(Math.atan2(slot.vy, slot.vx)).setVisible(true);

    if (cfg.token.batchId !== null && batchCounters) {
      batchCounters.set(cfg.token.batchId, (batchCounters.get(cfg.token.batchId) ?? 0) + 1);
    }
  }

  update(ctx: ProjectileUpdateCtx): void {
    const p14Moving = ctx.mods.windCurveOn && ctx.playerMovingMs >= PASSIVE_MECHANIC_PARAMS.P14.moveThresholdMs;
    const secondMirrorActive = ctx.deploy.mirrors.filter((m) => m.active).length >= 2;
    const spawnDerived = (cfg: ProjectileSpawn): void => this.spawn(cfg, ctx.mods, ctx.batchCounters);

    for (let i = this.activeList.length - 1; i >= 0; i--) {
      const p = this.activeList[i];
      p.lifeMs -= ctx.dtMs;
      if (p.lifeMs <= 0) {
        triggerProjExpire(p, ctx, spawnDerived);
        this.deactivateAt(i, ctx);
        continue;
      }

      if (p.behavior === 'sword') stepSwordProj(p, ctx, p14Moving);
      else if (p.behavior === 'boomerang' && p.swordPhase === 'return') stepBoomerangReturnProj(p, ctx, p14Moving, spawnDerived);
      else stepProjFlight(p, ctx, p14Moving, spawnDerived);
      if (!p.active) { this.deactivateAt(i, ctx); continue; }

      if (!p.mireBoosted && ctx.ground.checkMireBoost(p.x, p.y)) {
        p.mireBoosted = true; p.vx *= 1.25; p.vy *= 1.25; p.radius *= 1.25; p.baseScale *= 1.25; p.visual.setScale(p.baseScale);
      }

      if ((p.token.element === 'metal' || p.token.dualTraitElement === 'metal') && p.token.clearBudget.left > 0) {
        if (ctx.enemies.consumeFirstBulletInRadius(p.x, p.y, p.radius + 8)) {
          p.token.clearBudget.left -= 1;
          ctx.callbacks.onBulletCleared(p.x, p.y, 1);
        }
      }
      if (p.token.element === 'water' || p.token.dualTraitElement === 'water') {
        p.chillStepDist += Math.hypot(p.vx, p.vy) * ctx.dt;
        if (p.chillStepDist >= 24) { p.chillStepDist = 0; ctx.enemies.slowBulletsInRadius(p.x, p.y, 32, 0.45, 700); }
      }

      if (p.behavior === 'straight' && !p.mirrorRefracted) {
        const mirror = ctx.deploy.checkMirrorCrossing(p.x, p.y, p.radius);
        if (mirror) {
          refractProjThroughMirror(p, secondMirrorActive ? SKILL_MECHANIC_PARAMS.S08.secondMirrorDmgBonus : 0, spawnDerived);
          p.absorbed = true; this.deactivateAt(i, ctx); continue;
        }
      }
      if (p.behavior === 'straight' && ctx.deploy.checkVortexHit(p.x, p.y, p.radius, ctx.enemies, (e, dmg, fx, fy, kb) => ctx.hitEnemy(e, dmg, fx, fy, kb, p.token, false), (bx, by, ang, spd, bdmg, pierce, _el, _col, homing) => {
        spawnDerived({
          x: bx, y: by, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, radius: 7, damage: bdmg, knockback: 90,
          lifeMs: 900, pierceLeft: pierce, behavior: 'straight', homingTurnRad: homing ? 3.2 : 0,
          token: { ...p.token, isDerived: true, batchId: null }, mirrorRefracted: true,
        });
      })) {
        p.absorbed = true; this.deactivateAt(i, ctx); continue;
      }

      p.visual.setPosition(p.x, p.y);
      if (p.spinVisual) p.visual.rotation += 9 * ctx.dt;
      else p.visual.setRotation(Math.atan2(p.vy, p.vx));
      if (!this.checkEnemyHits(p, ctx, spawnDerived)) this.deactivateAt(i, ctx);
    }
  }

  private checkEnemyHits(p: ProjSlot, ctx: ProjectileUpdateCtx, spawnDerived: (cfg: ProjectileSpawn) => void): boolean {
    for (const e of ctx.enemies.queryCircle(p.x, p.y, p.radius)) {
      if (p.hitIds.has(e.id)) continue;
      p.hitIds.add(e.id);
      p.hitsDone += 1;
      p.catchedAnyHit = true;

      let dmg = p.damage; let kb = p.knockback;
      if (ctx.mods.closeRangeDmgMul > 1 && distanceSq(ctx.px, ctx.py, e.x, e.y) <= PASSIVE_MECHANIC_PARAMS.P15.closeRangePx ** 2) {
        dmg = Math.round(dmg * ctx.mods.closeRangeDmgMul); kb *= ctx.mods.closeRangeKbMul;
      }
      if (ctx.mods.longRangeStacks > 0) {
        const steps = Math.floor(Math.hypot(e.x - p.originX, e.y - p.originY) / PASSIVE_MECHANIC_PARAMS.P16.distanceStepPx);
        const gain = Math.min(PASSIVE_MECHANIC_PARAMS.P16.maxDmgGainPerStack, steps * PASSIVE_MECHANIC_PARAMS.P16.dmgGainPerStepPerStack) * ctx.mods.longRangeStacks;
        dmg = Math.round(dmg * (1 + gain));
      }
      if (p.hitsDone > 1 && !ctx.mods.pierceNoDecay) {
        dmg = Math.max(1, Math.round(dmg * Math.max(0.4, 1 - PASSIVE_MECHANIC_PARAMS.P32.pierceDecayPerHit * (p.hitsDone - 1))));
      }
      const killed = ctx.hitEnemy(e, dmg, p.x, p.y, kb, p.token, true);
      if (killed && p.token.defId === 'S04' && p.token.tier >= 4 && !p.token.isDerived) {
        const spd = Math.hypot(p.vx, p.vy) || 640;
        for (let k = 0; k < SKILL_MECHANIC_PARAMS.S04.tier4KillBonusShots; k++) {
          const a = Math.atan2(p.vy, p.vx) + (k === 0 ? -0.32 : 0.32);
          spawnDerived({
            x: p.x, y: p.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, radius: 6,
            damage: Math.round(p.damage * 0.8), knockback: 50, lifeMs: 800, pierceLeft: 0,
            behavior: 'straight', homingTurnRad: SKILL_MECHANIC_PARAMS.S04.homingTurnRateRadPerSec,
            token: { ...p.token, isDerived: true, batchId: null },
          });
        }
      }
      if (p.behavior === 'shieldThrow') {
        ctx.callbacks.onAddShield({ amount: SKILL_MECHANIC_PARAMS.S12.tier4HitShieldReturn });
        if (p.enemyBouncesLeft > 0) {
          p.enemyBouncesLeft -= 1;
          const next = ctx.enemies.active.find((cand) => cand.active && !p.hitIds.has(cand.id) && distanceSq(p.x, p.y, cand.x, cand.y) <= 280 * 280);
          if (next) { steerProjToward(p, next.x, next.y, 100); continue; }
        }
        return false;
      }
      if (p.splitOnHit > 0 && !p.token.isDerived) {
        const count = p.splitOnHit; p.splitOnHit = 0;
        for (let k = 0; k < count; k++) {
          const a = Math.atan2(p.vy, p.vx) + (k === 0 ? -0.45 : 0.45);
          spawnDerived({
            x: p.x, y: p.y, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, radius: 5,
            damage: Math.round(dmg * SKILL_MECHANIC_PARAMS.S02.tier4SplitDmgRatio),
            knockback: 40, lifeMs: 320, pierceLeft: 0, behavior: 'straight',
            token: { ...p.token, isDerived: true, batchId: null },
          });
        }
      }
      if (p.behavior === 'sword') continue;
      if (p.behavior === 'boomerang') { if (p.swordPhase === 'out') { p.swordPhase = 'return'; p.hitIds.clear(); } continue; }
      if (p.pierceLeft > 0) { p.pierceLeft -= 1; continue; }
      triggerProjExpire(p, ctx, spawnDerived);
      return false;
    }
    return true;
  }

  private pickProjVfxId(cfg: ProjectileSpawn): VfxId {
    if (cfg.behavior === 'sword') return 'proj_flying_sword';
    if (cfg.behavior === 'boomerang') return 'proj_boomerang';
    if (cfg.behavior === 'shieldThrow') return 'proj_shield_plate';
    if (cfg.token.defId === 'S03') return 'proj_orb';
    if (!cfg.token.isDerived && (cfg.token.defId === 'S02' || cfg.token.defId === 'S04')) return 'proj_needle';
    return 'proj_qi_blade';
  }

  private deactivateAt(index: number, ctx: ProjectileUpdateCtx): void {
    const p = this.activeList[index];
    this.activeList.splice(index, 1);
    p.active = false;
    p.visual.setScale(1).setVisible(false);
    if (!p.token.isDerived && !p.catchedAnyHit && !p.absorbed) ctx.callbacks.onWhiff();
    if (p.token.batchId !== null) {
      const left = (ctx.batchCounters.get(p.token.batchId) ?? 1) - 1;
      if (left <= 0) ctx.batchCounters.delete(p.token.batchId);
      else ctx.batchCounters.set(p.token.batchId, left);
      ctx.callbacks.onReleaseBatchEntity(p.token.batchId);
    }
  }

  clearAll(): void {
    for (const p of this.activeList) { p.active = false; p.visual.setScale(1).setVisible(false); }
    this.activeList.length = 0;
  }
}

export function trackBatchSpawn(batchCounters: Map<number, number>, batchId: number | null, stateRef?: Parameters<typeof registerBatchEntity>[0]): void {
  if (batchId === null) return;
  batchCounters.set(batchId, (batchCounters.get(batchId) ?? 0) + 1);
  if (stateRef) registerBatchEntity(stateRef, batchId);
}
