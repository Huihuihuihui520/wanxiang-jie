// 投射物飞行与特殊行为辅助（穿壁/弹射/折返飞剑/满血回旋反弹/玄镜折射/到期分裂）

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import { SKILL_MECHANIC_PARAMS } from '../data/skillParams';
import type { VfxId } from '../data/vfxCatalog';
import type { XinfaModifiers } from '../systems/xinfa';
import type { AttackCallbacks, CastToken, HitEnemyFn } from './AttackTypes';
import type { DeployableSystem } from './DeployableSystem';
import type { EnemyManager } from './EnemyManager';
import type { GroundAndBeamSystem } from './GroundAndBeamSystem';
import type { PixelVfxPlayOpts } from './PixelVfxManager';

export type ProjBehavior = 'straight' | 'sword' | 'boomerang' | 'shieldThrow';

export interface ProjectileSpawn {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly damage: number;
  readonly knockback: number;
  readonly lifeMs: number;
  readonly pierceLeft: number;
  readonly behavior: ProjBehavior;
  readonly token: CastToken;
  readonly homingTurnRad?: number;
  readonly bouncesLeft?: number;
  readonly wrapLeft?: number;
  readonly bounceDmgGain?: number;
  readonly bounceSpeedGain?: number;
  readonly enemyBouncesLeft?: number;
  readonly swordMaxDist?: number;
  readonly swordOrbitMs?: number;
  readonly swordDropScar?: boolean;
  readonly healPerCatch?: number;
  readonly splitOnHit?: number;
  readonly burstOnExpire?: number;
  readonly splashOnExpireRadius?: number;
  readonly splashOnExpireRatio?: number;
  readonly isLineProj?: boolean;
  readonly mirrorRefracted?: boolean;
  readonly fullHpReboundsLeft?: number;
}

export interface ProjSlot {
  active: boolean;
  x: number;
  y: number;
  originX: number;
  originY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  lifeMs: number;
  pierceLeft: number;
  behavior: ProjBehavior;
  token: CastToken;
  homingTurnRad: number;
  bouncesLeft: number;
  wrapLeft: number;
  bounceDmgGain: number;
  bounceSpeedGain: number;
  enemyBouncesLeft: number;
  swordPhase: 'out' | 'pause' | 'orbit' | 'return';
  swordDist: number;
  swordMaxDist: number;
  swordTimerMs: number;
  swordOrbitAngle: number;
  swordOrbitMs: number;
  swordDropScar: boolean;
  scarTimerMs: number;
  healPerCatch: number;
  catchedAnyHit: boolean;
  fullHpReboundsLeft: number;
  splitOnHit: number;
  burstOnExpire: number;
  splashOnExpireRadius: number;
  splashOnExpireRatio: number;
  isLineProj: boolean;
  mirrorRefracted: boolean;
  mireBoosted: boolean;
  chillStepDist: number;
  hitsDone: number;
  absorbed: boolean;
  baseScale: number;
  spinVisual: boolean;
  readonly hitIds: Set<number>;
  readonly visual: Phaser.GameObjects.Sprite;
}

export interface ProjectileUpdateCtx {
  readonly dtMs: number;
  readonly dt: number;
  readonly px: number;
  readonly py: number;
  readonly playerFullHp: boolean;
  readonly playerMovingMs: number;
  readonly enemies: EnemyManager;
  readonly deploy: DeployableSystem;
  readonly ground: GroundAndBeamSystem;
  readonly mods: XinfaModifiers;
  readonly callbacks: AttackCallbacks;
  readonly batchCounters: Map<number, number>;
  readonly hitEnemy: HitEnemyFn;
  readonly playAreaVfx: (id: VfxId, x: number, y: number, radius: number, opts?: Omit<PixelVfxPlayOpts, 'scale'>) => void;
}

export type SpawnDerivedFn = (cfg: ProjectileSpawn) => void;

export function steerProjToward(p: ProjSlot, tx: number, ty: number, maxRad: number): void {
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

export function stepProjFlight(p: ProjSlot, ctx: ProjectileUpdateCtx, p14Moving: boolean, spawnFn: SpawnDerivedFn): void {
  const turn = Math.max(p.homingTurnRad, p14Moving ? PASSIVE_MECHANIC_PARAMS.P14.homingTurnRateRadPerSec : 0);
  if (turn > 0) {
    const target = ctx.enemies.findPriorityTarget(p.x, p.y, 320, 'shooter_first');
    if (target) steerProjToward(p, target.x, target.y, turn * ctx.dt);
  }
  const spdMul = p14Moving ? 1 + PASSIVE_MECHANIC_PARAMS.P14.projSpeedBonus : 1;
  p.x += p.vx * spdMul * ctx.dt;
  p.y += p.vy * spdMul * ctx.dt;

  const hitX = p.x < ARENA.left + p.radius || p.x > ARENA.right - p.radius;
  const hitY = p.y < ARENA.top + p.radius || p.y > ARENA.bottom - p.radius;
  if (!hitX && !hitY) return;

  if (p.wrapLeft > 0) {
    p.wrapLeft -= 1;
    if (p.x < ARENA.left) p.x = ARENA.right - p.radius - 2;
    else if (p.x > ARENA.right) p.x = ARENA.left + p.radius + 2;
    if (p.y < ARENA.top) p.y = ARENA.bottom - p.radius - 2;
    else if (p.y > ARENA.bottom) p.y = ARENA.top + p.radius + 2;
    p.damage = Math.round(p.damage * (1 + PASSIVE_MECHANIC_PARAMS.P10.wrapDmgBonus));
    p.radius *= 1 + PASSIVE_MECHANIC_PARAMS.P10.wrapRadiusBonus;
    p.baseScale *= 1 + PASSIVE_MECHANIC_PARAMS.P10.wrapRadiusBonus;
    p.visual.setScale(p.baseScale);
    p.hitIds.clear();
    return;
  }
  if (p.bouncesLeft > 0) {
    p.bouncesLeft -= 1;
    if (hitX) { p.vx = -p.vx; p.x = Phaser.Math.Clamp(p.x, ARENA.left + p.radius, ARENA.right - p.radius); }
    if (hitY) { p.vy = -p.vy; p.y = Phaser.Math.Clamp(p.y, ARENA.top + p.radius, ARENA.bottom - p.radius); }
    p.damage = Math.round(p.damage * (1 + p.bounceDmgGain));
    p.vx *= 1 + p.bounceSpeedGain; p.vy *= 1 + p.bounceSpeedGain;
    p.hitIds.clear();
    if (p.token.defId === 'S03' && p.token.tier >= 3) {
      const shockDmg = Math.round(p.damage * SKILL_MECHANIC_PARAMS.S03.tier3WallShockDmgRatio);
      ctx.playAreaVfx('fx_star_impact', p.x, p.y, SKILL_MECHANIC_PARAMS.S03.tier3WallShockRadiusPx, { tint: p.token.colorHex });
      for (const e of ctx.enemies.queryCircle(p.x, p.y, SKILL_MECHANIC_PARAMS.S03.tier3WallShockRadiusPx)) {
        ctx.hitEnemy(e, shockDmg, p.x, p.y, 120, p.token, false);
      }
    }
    return;
  }
  if (p.behavior === 'boomerang') { p.swordPhase = 'return'; p.hitIds.clear(); return; }
  triggerProjExpire(p, ctx, spawnFn);
  p.active = false;
}

export function stepSwordProj(p: ProjSlot, ctx: ProjectileUpdateCtx, p14Moving: boolean): void {
  const retMul = p14Moving ? 1 + PASSIVE_MECHANIC_PARAMS.P14.returnSpeedBonus : 1;
  if (p.swordDropScar) {
    p.scarTimerMs += ctx.dtMs;
    if (p.scarTimerMs >= 160) {
      p.scarTimerMs = 0;
      const scarDmg = Math.max(1, Math.round(p.damage * SKILL_MECHANIC_PARAMS.S01.tier4ScarDmgRatio));
      ctx.ground.spawnZone('scar', p.x, p.y, 24, SKILL_MECHANIC_PARAMS.S01.tier4ScarDurationMs, SKILL_MECHANIC_PARAMS.S01.tier4ScarTickMs, scarDmg, p.token.colorHex);
    }
  }
  if (p.swordPhase === 'out') {
    const stepX = p.vx * ctx.dt; const stepY = p.vy * ctx.dt;
    p.x += stepX; p.y += stepY; p.swordDist += Math.hypot(stepX, stepY);
    if (p.swordDist >= p.swordMaxDist || p.x < ARENA.left || p.x > ARENA.right || p.y < ARENA.top || p.y > ARENA.bottom) {
      p.swordPhase = p.swordOrbitMs > 0 ? 'orbit' : 'pause';
      p.swordTimerMs = p.swordOrbitMs > 0 ? p.swordOrbitMs : SKILL_MECHANIC_PARAMS.S01.turnPauseMs;
      p.swordOrbitAngle = Math.atan2(p.y - ctx.py, p.x - ctx.px);
      p.hitIds.clear();
    }
    return;
  }
  if (p.swordPhase === 'orbit') {
    p.swordTimerMs -= ctx.dtMs; p.swordOrbitAngle += 5.4 * ctx.dt;
    p.x = ctx.px + Math.cos(p.swordOrbitAngle) * SKILL_MECHANIC_PARAMS.S01.tier3OrbitRadiusPx;
    p.y = ctx.py + Math.sin(p.swordOrbitAngle) * SKILL_MECHANIC_PARAMS.S01.tier3OrbitRadiusPx;
    if (p.swordTimerMs <= 0) { p.swordPhase = 'return'; p.hitIds.clear(); }
    return;
  }
  if (p.swordPhase === 'pause') {
    p.swordTimerMs -= ctx.dtMs;
    if (p.swordTimerMs <= 0) { p.swordPhase = 'return'; p.hitIds.clear(); }
    return;
  }
  const spd = Math.hypot(p.vx, p.vy) * retMul;
  const dx = ctx.px - p.x; const dy = ctx.py - p.y; const d = Math.hypot(dx, dy);
  if (d <= 22) { p.active = false; return; }
  p.vx = (dx / d) * spd; p.vy = (dy / d) * spd;
  p.x += p.vx * ctx.dt; p.y += p.vy * ctx.dt;
}

export function stepBoomerangReturnProj(p: ProjSlot, ctx: ProjectileUpdateCtx, p14Moving: boolean, spawnFn: SpawnDerivedFn): void {
  const spd = Math.hypot(p.vx, p.vy) * (p14Moving ? 1 + PASSIVE_MECHANIC_PARAMS.P14.returnSpeedBonus : 1);
  const dx = ctx.px - p.x; const dy = ctx.py - p.y; const d = Math.hypot(dx, dy);
  if (d <= 24) {
    if (p.catchedAnyHit && p.healPerCatch > 0) ctx.callbacks.onHeal(p.healPerCatch, true);
    if (ctx.playerFullHp && p.fullHpReboundsLeft > 0) {
      p.fullHpReboundsLeft -= 1;
      const target = ctx.enemies.findPriorityTarget(p.x, p.y, 440, 'highest_hp');
      if (target) {
        p.swordPhase = 'out'; p.hitIds.clear();
        p.damage = Math.round(p.damage * SKILL_MECHANIC_PARAMS.S13.fullHpReboundDmgMult);
        const tx = target.x - p.x; const ty = target.y - p.y; const td = Math.hypot(tx, ty) || 1;
        p.vx = (tx / td) * spd; p.vy = (ty / td) * spd;
        if (p.token.tier >= 4) {
          for (let k = 0; k < SKILL_MECHANIC_PARAMS.S13.tier4ReboundSplashCount; k++) {
            const a = Math.atan2(p.vy, p.vx) + (k - 1) * 0.35;
            spawnFn({
              x: p.x, y: p.y, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, radius: 6,
              damage: Math.round(p.damage * SKILL_MECHANIC_PARAMS.S13.tier4ReboundSplashDmgRatio),
              knockback: 70, lifeMs: 700, pierceLeft: 0, behavior: 'straight',
              token: { ...p.token, isDerived: true, batchId: null }, mirrorRefracted: true,
            });
          }
        }
        return;
      }
    }
    p.active = false; return;
  }
  p.vx = (dx / d) * spd; p.vy = (dy / d) * spd;
  p.x += p.vx * ctx.dt; p.y += p.vy * ctx.dt;
}

export function refractProjThroughMirror(p: ProjSlot, dmgBonus: number, spawnFn: SpawnDerivedFn): void {
  const split = p.token.pressure >= 4 ? SKILL_MECHANIC_PARAMS.S08.refractSplitCountFullPressure : SKILL_MECHANIC_PARAMS.S08.refractSplitCountBase;
  const step = Phaser.Math.DegToRad(SKILL_MECHANIC_PARAMS.S08.refractAngleStepDeg);
  const baseA = Math.atan2(p.vy, p.vx);
  const spd = Math.hypot(p.vx, p.vy) * (1 + SKILL_MECHANIC_PARAMS.S08.refractSpeedBoost);
  const childDmg = Math.max(1, Math.round(p.damage * SKILL_MECHANIC_PARAMS.S08.refractChildDmgMult * (1 + dmgBonus)));
  for (let i = 0; i < split; i++) {
    const a = baseA + (i - (split - 1) / 2) * step;
    spawnFn({
      x: p.x, y: p.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, radius: p.radius * 0.9,
      damage: childDmg, knockback: p.knockback * 0.65, lifeMs: 900, pierceLeft: p.pierceLeft,
      behavior: 'straight', mirrorRefracted: true, token: { ...p.token, isDerived: true, batchId: null },
    });
  }
}

export function triggerProjExpire(p: ProjSlot, ctx: ProjectileUpdateCtx, spawnFn: SpawnDerivedFn): void {
  if (p.burstOnExpire > 0) {
    for (let i = 0; i < p.burstOnExpire; i++) {
      const a = (Math.PI * 2 * i) / p.burstOnExpire;
      spawnFn({
        x: p.x, y: p.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, radius: 5,
        damage: Math.round(p.damage * SKILL_MECHANIC_PARAMS.S03.tier4FragmentDmgRatio),
        knockback: 60, lifeMs: 650, pierceLeft: 0, bouncesLeft: SKILL_MECHANIC_PARAMS.S03.tier4FragmentBounces,
        behavior: 'straight', token: { ...p.token, isDerived: true, batchId: null },
      });
    }
  }
  if (p.splashOnExpireRadius > 0) {
    const dmg = Math.round(p.damage * p.splashOnExpireRatio);
    ctx.playAreaVfx('fx_react_fire_metal', p.x, p.y, p.splashOnExpireRadius, { tint: p.token.colorHex });
    for (const e of ctx.enemies.queryCircle(p.x, p.y, p.splashOnExpireRadius)) {
      ctx.hitEnemy(e, dmg, p.x, p.y, 110, p.token, false);
    }
  }
}
