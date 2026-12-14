// v2.0 攻击与特效总管：协调统一投射物池、部署场域、地面光束与像素特效、五行双词条与 150ms 引雷触发

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { ARTIFACT_BY_ID } from '../data/artifacts';
import { ELEMENT_META } from '../data/elements';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import { SKILL_MECHANIC_PARAMS } from '../data/skillParams';
import type { Element } from '../data/types';
import { calcArtifactDamage } from '../systems/combat';
import type { CycleCastEvent } from '../systems/cycle';
import { applyArmorBreak, applyBurn, applySeed, applySlow, applySurge, tickEarthPoise } from '../systems/enemyStatus';
import { findBounceTarget } from '../systems/targeting';
import type { XinfaModifiers } from '../systems/xinfa';
import { dispatchGongfaCast, resolveCastAim, type DispatchDeps } from './AttackSkillDispatch';
import { DUMMY_CAST_TOKEN, type AttackCallbacks, type CastToken, type RingVfxFn } from './AttackTypes';
import { DeployableSystem } from './DeployableSystem';
import type { EnemyInstance, EnemyManager } from './EnemyManager';
import { GroundAndBeamSystem } from './GroundAndBeamSystem';
import { PixelVfxManager } from './PixelVfxManager';
import { ProjectileSystem, type ProjectileSpawn } from './ProjectileSystem';

interface PendingS04Shot { delayMs: number; px: number; py: number; aim: number; dmg: number; token: CastToken; isFinal: boolean; }
interface PendingEchoShot { delayMs: number; sourceId: string; px: number; py: number; aim: number; dmg: number; token: CastToken; }
interface RingEffect { active: boolean; elapsedMs: number; durationMs: number; readonly arc: Phaser.GameObjects.Arc; }

export class AttackManager {
  readonly pixelVfx: PixelVfxManager;
  readonly projectiles: ProjectileSystem;
  readonly deploy: DeployableSystem;
  readonly ground: GroundAndBeamSystem;
  readonly batchCounters = new Map<number, number>();
  private readonly rings: RingEffect[] = [];
  private readonly s04Queue: PendingS04Shot[] = [];
  private readonly echoQueue: PendingEchoShot[] = [];
  private shareGroupSeq = 1;

  constructor(scene: Phaser.Scene) {
    this.pixelVfx = new PixelVfxManager(scene);
    this.projectiles = new ProjectileSystem(scene);
    const playFn = (id: Parameters<PixelVfxManager['play']>[0], x: number, y: number, opts?: Parameters<PixelVfxManager['play']>[3]): void => {
      this.pixelVfx.play(id, x, y, opts);
    };
    this.deploy = new DeployableSystem(scene, playFn);
    this.ground = new GroundAndBeamSystem(scene, playFn);
    for (let i = 0; i < 24; i++) {
      this.rings.push({ active: false, elapsedMs: 0, durationMs: 220, arc: scene.add.circle(0, 0, 40, 0xffffff, 0.25).setDepth(DEPTH.playerVfx).setVisible(false) });
    }
  }

  executeCast(
    cast: CycleCastEvent,
    px: number,
    py: number,
    cursorAngle: number,
    spiritPower: number,
    playerDamageMul: number,
    baseCritRate: number,
    critMult: number,
    mods: XinfaModifiers,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
    getShield: () => number,
    setShield: (v: number) => void,
  ): void {
    const def = ARTIFACT_BY_ID[cast.defId];
    if (!def) return;
    const meta = ELEMENT_META[cast.element];
    const token: CastToken = {
      slotIndex: cast.slotIndex, defId: cast.defId, tier: cast.tier, element: cast.element,
      dualTraitElement: cast.dualTraitElement, role: cast.role, pressure: cast.pressure,
      speedMul: cast.speedMul, areaMul: cast.areaMul,
      batchId: cast.batchId, spiritPower, playerDamageMul,
      critRate: baseCritRate + cast.critBonus, critMult,
      colorHex: meta.hex, colorCss: meta.css, isDerived: false,
      shieldCannonBonusDmg: 0, shieldCannonExtraPierce: 0, clearBudget: { left: 6 },
    };

    const deps = this.createDeps(mods, enemies, callbacks, getShield, setShield);
    const extraProj = mods.emptySlotProjBonus + cast.extraProjFromP02;

    if (cast.defId === 'S14' && cast.echoSource) {
      const echoDef = ARTIFACT_BY_ID[cast.echoSource.defId];
      const echoMult = 0.85 + Math.min(0.3, cast.pressure * SKILL_MECHANIC_PARAMS.S14.pressureEchoMultGainPerStack);
      const echoDmg = Math.round(calcArtifactDamage(echoDef, cast.tier, spiritPower, cast.damageMul, playerDamageMul) * echoMult);
      const aim = resolveCastAim(cast.echoSource.defId, px, py, cursorAngle, mods, enemies);
      dispatchGongfaCast(cast.echoSource.defId, px, py, aim, echoDmg, extraProj, token, deps);
      if (cast.tier >= 3) {
        this.echoQueue.push({
          delayMs: SKILL_MECHANIC_PARAMS.S14.tier3AfterEchoDelayMs,
          sourceId: cast.echoSource.defId, px, py, aim,
          dmg: Math.round(echoDmg * SKILL_MECHANIC_PARAMS.S14.tier3AfterEchoDmgMult),
          token: { ...token, isDerived: true, batchId: null },
        });
      }
    } else {
      const dmg = calcArtifactDamage(def, cast.tier, spiritPower, cast.damageMul, playerDamageMul);
      const aim = resolveCastAim(cast.defId, px, py, cursorAngle, mods, enemies);
      dispatchGongfaCast(cast.defId, px, py, aim, dmg, extraProj, token, deps);
    }

    if (cast.overflowArrowsCount > 0) this.fireOverflowArrows(px, py, cursorAngle, spiritPower, cast.element, cast.overflowArrowsCount, mods, enemies);
    this.deploy.fireAllTurrets(enemies, (x, y, ang, spd, bdmg, pierce, el, col, homing) => {
      this.fireDerivedBolt(x, y, ang, spd, bdmg, pierce, el, col, mods, homing);
    });
  }

  fireOverflowArrows(px: number, py: number, fallbackAng: number, spiritPower: number, el: Element, count: number, mods: XinfaModifiers, enemies: EnemyManager): void {
    const col = ELEMENT_META[el].hex;
    const t = enemies.findPriorityTarget(px, py, 560, 'shooter_first');
    const baseAng = t ? Math.atan2(t.y - py, t.x - px) : fallbackAng;
    const dmg = Math.max(1, Math.round(spiritPower * PASSIVE_MECHANIC_PARAMS.P03.arrowDmgRatio));
    for (let i = 0; i < count; i++) {
      const a = baseAng + (i - (count - 1) / 2) * 0.16;
      this.fireDerivedBolt(px, py, a, PASSIVE_MECHANIC_PARAMS.P03.arrowSpeedPx, dmg, 0, el, col, mods, true);
    }
  }

  fireClearReflectBlades(px: number, py: number, spiritPower: number, mods: XinfaModifiers, enemies: EnemyManager, count = 1): void {
    const col = ELEMENT_META.metal.hex;
    const t = enemies.findPriorityTarget(px, py, 600, 'shooter_first');
    const baseAng = t ? Math.atan2(t.y - py, t.x - px) : 0;
    const dmg = Math.max(1, Math.round(spiritPower * PASSIVE_MECHANIC_PARAMS.P13.bladeDmgRatio));
    for (let i = 0; i < Math.min(PASSIVE_MECHANIC_PARAMS.P13.maxBladesPerCast, count); i++) {
      this.fireDerivedBolt(px, py, baseAng + i * 0.18, PASSIVE_MECHANIC_PARAMS.P13.bladeSpeedPx, dmg, PASSIVE_MECHANIC_PARAMS.P13.bladePierce, 'metal', col, mods, false);
    }
  }

  fireDerivedBolt(x: number, y: number, ang: number, speed: number, dmg: number, pierce: number, element: Element, colorHex: number, mods: XinfaModifiers, homing = false): void {
    this.projectiles.spawn({
      x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, radius: 6,
      damage: dmg, knockback: 65, lifeMs: 950, pierceLeft: pierce, behavior: 'straight',
      homingTurnRad: homing ? 3.8 : 0, mirrorRefracted: true,
      token: { ...DUMMY_CAST_TOKEN, element, colorHex, colorCss: ELEMENT_META[element].css, isDerived: true, batchId: null },
    }, mods, this.batchCounters);
  }

  update(
    dtMs: number,
    px: number,
    py: number,
    playerFullHp: boolean,
    playerMovingMs: number,
    pickupRadius: number,
    mods: XinfaModifiers,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
    getShield: () => number,
    setShield: (v: number) => void,
  ): void {
    const dt = dtMs / 1000;
    const deps = this.createDeps(mods, enemies, callbacks, getShield, setShield);
    const spawnRing: RingVfxFn = (x, y, r, fc, fa, sc, dur) => this.spawnRingVfx(x, y, r, fc, fa, sc, dur);
    const spawnBolt = (x: number, y: number, ang: number, spd: number, bdmg: number, pierce: number, el: Element, col: number, homing = false): void => {
      this.fireDerivedBolt(x, y, ang, spd, bdmg, pierce, el, col, mods, homing);
    };

    for (let i = this.s04Queue.length - 1; i >= 0; i--) {
      const q = this.s04Queue[i];
      q.delayMs -= dtMs;
      if (q.delayMs > 0) continue;
      this.s04Queue.splice(i, 1);
      const spd = ARTIFACT_BY_ID.S04.baseSpeedPx;
      this.projectiles.spawn({
        x: q.px, y: q.py, vx: Math.cos(q.aim) * spd, vy: Math.sin(q.aim) * spd, radius: 6, damage: q.dmg, knockback: 50,
        lifeMs: 1100, pierceLeft: q.token.shieldCannonExtraPierce, behavior: 'straight',
        homingTurnRad: SKILL_MECHANIC_PARAMS.S04.homingTurnRateRadPerSec,
        splashOnExpireRadius: q.isFinal && q.token.tier >= 3 ? SKILL_MECHANIC_PARAMS.S04.tier3FinalSplashRadiusPx : 0,
        splashOnExpireRatio: SKILL_MECHANIC_PARAMS.S04.tier3FinalSplashDmgRatio, token: q.token,
      }, mods, this.batchCounters);
    }

    for (let i = this.echoQueue.length - 1; i >= 0; i--) {
      const q = this.echoQueue[i];
      q.delayMs -= dtMs;
      if (q.delayMs > 0) continue;
      this.echoQueue.splice(i, 1);
      dispatchGongfaCast(q.sourceId, q.px, q.py, q.aim, q.dmg, 0, q.token, deps);
    }

    this.projectiles.update({ dtMs, dt, px, py, playerFullHp, playerMovingMs, enemies, deploy: this.deploy, ground: this.ground, mods, callbacks, batchCounters: this.batchCounters, hitEnemy: deps.hitEnemy, spawnRing });
    this.deploy.update(dtMs, dt, px, py, enemies, deps.hitEnemy, spawnRing, spawnBolt, callbacks);
    this.ground.update(dtMs, px, py, pickupRadius, enemies, deps.hitEnemy, spawnRing, callbacks, (sx, sy, tok) => {
      for (let k = 0; k < SKILL_MECHANIC_PARAMS.S06.tier3SparkCount; k++) {
        spawnBolt(sx, sy, (Math.PI * 2 * k) / 4, 480, Math.round(tok.spiritPower * SKILL_MECHANIC_PARAMS.S06.tier3SparkDmgRatio), 0, tok.element, tok.colorHex, false);
      }
    });
    for (const r of this.rings) {
      if (!r.active) continue;
      r.elapsedMs += dtMs;
      const u = Math.min(1, r.elapsedMs / r.durationMs);
      r.arc.setScale(0.35 + u * 0.65).setAlpha(Math.max(0, 1 - u));
      if (u >= 1) { r.active = false; r.arc.setVisible(false); }
    }
  }

  spawnRingVfx(x: number, y: number, radius: number, fillColor: number, fillAlpha: number, strokeColor: number, durationMs = 220): void {
    const slot = this.rings.find((r) => !r.active) ?? this.rings[0];
    slot.active = true; slot.elapsedMs = 0; slot.durationMs = durationMs;
    slot.arc.setPosition(x, y).setRadius(radius).setFillStyle(fillColor, fillAlpha).setStrokeStyle(2, strokeColor, 0.9).setScale(0.35).setAlpha(1).setVisible(true);
  }

  clearAll(): void {
    this.s04Queue.length = 0; this.echoQueue.length = 0; this.batchCounters.clear();
    this.projectiles.clearAll(); this.deploy.clearAll(); this.ground.clearAll(); this.pixelVfx.clearAll();
    for (const r of this.rings) { r.active = false; r.arc.setVisible(false); }
  }

  private createDeps(mods: XinfaModifiers, enemies: EnemyManager, callbacks: AttackCallbacks, getShield: () => number, setShield: (v: number) => void): DispatchDeps {
    const spawnProj = (cfg: ProjectileSpawn): void => this.projectiles.spawn(cfg, mods, this.batchCounters);
    const hitEnemy = (enemy: EnemyInstance, rawDamage: number, fx: number, fy: number, kb: number, token: CastToken, isProj = false): boolean => {
      if (!enemy.active) return false;
      const exposedCrit = enemy.status.exposedMs > 0 ? enemy.status.exposedBonusMult : 0;
      const crit = Math.random() < token.critRate + exposedCrit;
      let dmg = Math.max(1, Math.round(rawDamage * (crit ? token.critMult : 1)));
      if (enemy.status.surgeMs > 0) {
        enemy.status.surgeMs = 0;
        dmg = Math.round(dmg * 1.15);
      }
      if (token.batchId !== null) callbacks.onAnnihilateBatch(token.batchId, enemy.x, enemy.y);

      this.applyTrait(token.element, enemy, fx, fy, kb, token, mods, enemies, callbacks, hitEnemy);
      if (token.dualTraitElement && token.dualTraitElement !== token.element) {
        this.applyTrait(token.dualTraitElement, enemy, fx, fy, kb * 0.5, token, mods, enemies, callbacks, hitEnemy);
      }

      const len = Math.hypot(enemy.x - fx, enemy.y - fy) || 1;
      callbacks.onHit({ x: enemy.x, y: enemy.y, dirX: (enemy.x - fx) / len, dirY: (enemy.y - fy) / len, damage: dmg, pressure: token.pressure, colorHex: token.colorHex, colorCss: token.colorCss });

      if (enemy.status.lightningRodMs > 0 && enemy.status.lightningRodIcdMs <= 0 && !token.isDerived) {
        enemy.status.lightningRodIcdMs = SKILL_MECHANIC_PARAMS.S07.strikeIcdMs;
        this.strikeRod(enemy, Math.round(token.spiritPower * SKILL_MECHANIC_PARAMS.S07.strikeDmgRatio), token, 1, new Set([enemy.id]), enemies, hitEnemy);
      }
      return enemies.damage(enemy, dmg, fx, fy, kb, callbacks.onKill, isProj);
    };

    return {
      enemies, deploy: this.deploy, ground: this.ground,
      pixelVfx: (id, x, y, opts) => this.pixelVfx.play(id, x, y, opts),
      mods, batchCounters: this.batchCounters, getShield, setShield, spawnProj,
      queueS04Shot: (delayMs, px, py, aim, dmg, token, isFinal) => this.s04Queue.push({ delayMs, px, py, aim, dmg, token, isFinal }),
      queueEchoAftershock: (delayMs, sourceId, px, py, aim, dmg, token) => this.echoQueue.push({ delayMs, sourceId, px, py, aim, dmg, token }),
      hitEnemy,
      spawnRing: (x, y, r, fc, fa, sc, dur) => this.spawnRingVfx(x, y, r, fc, fa, sc, dur),
      strikeRod: (target, baseDmg, token, chainLeft, visited) => this.strikeRod(target, baseDmg, token, chainLeft, visited, enemies, hitEnemy),
      nextShareGroupId: () => this.shareGroupSeq++,
      callbacks,
    };
  }

  private applyTrait(
    el: Element,
    e: EnemyInstance,
    fx: number,
    fy: number,
    _kb: number,
    token: CastToken,
    mods: XinfaModifiers,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
    hitEnemy: DispatchDeps['hitEnemy'],
  ): void {
    if (el === 'metal') {
      applyArmorBreak(e.status, 1, 4000);
    } else if (el === 'wood') {
      if (mods.metalWoodSynergyOn && e.status.armorBreakStacks > 0) {
        callbacks.onHeal(PASSIVE_MECHANIC_PARAMS.P21.woodSeedHitArmorBreakHeal, true);
      }
      if (applySeed(e.status, 4000)) {
        e.status.seedStacks = 0;
        if (mods.metalWoodSynergyOn) applyArmorBreak(e.status, PASSIVE_MECHANIC_PARAMS.P21.metalSeedArmorBreakStacks, 4000);
        const mult = mods.metalWoodSynergyOn && e.status.armorBreakStacks > 0 ? PASSIVE_MECHANIC_PARAMS.P21.metalSeedBurstMult : 1;
        this.spawnRingVfx(e.x, e.y, 48, ELEMENT_META.wood.hex, 0.25, 0xffffff, 180);
        enemies.damage(e, Math.round(token.spiritPower * 0.45 * mult), fx, fy, 40, callbacks.onKill, false);
      }
    } else if (el === 'water') {
      applySlow(e.status, 0.72, 1600);
      applySurge(e.status, 2500);
    } else if (el === 'fire') {
      applyBurn(e.status, 1, 3000);
      if (mods.iceFireShatterOn && e.status.slowMs > 0 && e.status.shatterIcdMs <= 0) {
        e.status.shatterIcdMs = 1200;
        const sDmg = Math.round(token.spiritPower * PASSIVE_MECHANIC_PARAMS.P20.shatterDmgRatio);
        this.spawnRingVfx(e.x, e.y, PASSIVE_MECHANIC_PARAMS.P20.shatterRadiusPx, 0x38bdf8, 0.28, 0xff7a26, 200);
        for (const near of enemies.queryCircle(e.x, e.y, PASSIVE_MECHANIC_PARAMS.P20.shatterRadiusPx)) {
          hitEnemy(near, sDmg, e.x, e.y, 90, { ...token, isDerived: true, batchId: null }, false);
        }
      }
    } else if (el === 'earth' && (e.def.knockbackResist ?? 1) === 0 && tickEarthPoise(e.status)) {
      enemies.damage(e, Math.round(token.spiritPower * 0.8), fx, fy, 0, callbacks.onKill, false);
    }
  }

  private strikeRod(target: EnemyInstance, dmg: number, token: CastToken, chainLeft: number, visited: Set<number>, enemies: EnemyManager, hitEnemy: DispatchDeps['hitEnemy']): void {
    this.pixelVfx.play('lightning_strike', target.x, target.y, { tint: ELEMENT_META.water.hex, scale: 0.7 });
    this.spawnRingVfx(target.x, target.y, SKILL_MECHANIC_PARAMS.S07.strikeRadiusPx, 0x3cc8f5, 0.28, 0xffffff, 180);
    for (const e of enemies.queryCircle(target.x, target.y, SKILL_MECHANIC_PARAMS.S07.strikeRadiusPx)) {
      hitEnemy(e, dmg, target.x, target.y, 40, { ...token, isDerived: true, batchId: null }, false);
    }
    if (chainLeft <= 0) return;
    const next = findBounceTarget(target.x, target.y, enemies.active, SKILL_MECHANIC_PARAMS.S07.chainJumpRangePx, visited);
    if (next) {
      visited.add(next.id);
      this.ground.drawBeam([{ x: target.x, y: target.y }, { x: next.x, y: next.y }], 0x3cc8f5, 4, 150);
      this.strikeRod(next, Math.round(dmg * 0.78), token, chainLeft - 1, visited, enemies, hitEnemy);
    }
  }
}
