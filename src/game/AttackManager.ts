// 进攻轴功法执行器：12 本功法形态 + 五行命中/施放双触发词条 + 3/4 阶质变 + 回响诀复刻

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { ARTIFACT_BY_ID } from '../data/artifacts';
import { ELEMENT_META } from '../data/elements';
import type { ArtifactDef, Element } from '../data/types';
import { clampToArena } from '../systems/arena';
import { calcArtifactDamage } from '../systems/combat';
import type { CycleCastEvent } from '../systems/cycle';
import { applyBurn, applyRoot, applySlow, applyVuln } from '../systems/enemyStatus';
import { inSector } from '../systems/geometry';
import { findBounceTarget, findNearest } from '../systems/targeting';
import type { XinfaModifiers } from '../systems/xinfa';
import type { AttackCallbacks, CastToken, HitTelemetry } from './AttackTypes';
import type { ReflectedBulletSeed } from './EnemyAux';
import type { EnemyInstance, EnemyManager } from './EnemyManager';
import { PersistentAttacks } from './PersistentAttacks';
import { PixelVfxManager } from './PixelVfxManager';
import { ProjectileSystem } from './ProjectileSystem';

export type { AttackCallbacks, HitTelemetry };

const MAX_VFX_RINGS = 24;

export class AttackManager {
  private readonly scene: Phaser.Scene;
  readonly projectiles: ProjectileSystem;
  readonly persistent: PersistentAttacks;
  readonly pixelVfx: PixelVfxManager;
  private readonly vfxRings: Phaser.GameObjects.Arc[] = [];
  private readonly slashGraphics: Phaser.GameObjects.Graphics;
  private vfxCursor = 0;
  private slashTimerMs = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.projectiles = new ProjectileSystem(scene);
    this.pixelVfx = new PixelVfxManager(scene);
    this.persistent = new PersistentAttacks(scene, (id, x, y, opts) => this.pixelVfx.play(id, x, y, opts));
    for (let i = 0; i < MAX_VFX_RINGS; i++) {
      this.vfxRings.push(scene.add.circle(0, 0, 40, 0xffffff, 0.16).setStrokeStyle(3, 0xffffff, 0.9).setDepth(DEPTH.playerVfx).setVisible(false));
    }
    this.slashGraphics = scene.add.graphics().setDepth(DEPTH.playerVfx);
  }

  executeCast(
    cast: CycleCastEvent,
    px: number,
    py: number,
    playerDamageMul: number,
    mods: XinfaModifiers,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
    powerScale = 1,
  ): void {
    const def = ARTIFACT_BY_ID[cast.defId];
    if (!def) return;

    if (def.form === 'echo_chant') {
      if (cast.echoSource) {
        const echoPower = (cast.tier >= 4 ? 1 : cast.tier >= 3 ? 0.8 : 0.6) + mods.echoPowerBonus;
        const echoedCast: CycleCastEvent = {
          ...cast,
          defId: cast.echoSource.defId,
          tier: cast.echoSource.tier,
          element: cast.tier >= 4 ? cast.element : cast.echoSource.element,
          echoSource: null,
        };
        this.executeCast(echoedCast, px, py, playerDamageMul, mods, enemies, callbacks, echoPower);
        if (cast.tier >= 4) this.triggerNonAttackTrait(cast.element, px, py, 200, mods, enemies, callbacks);
      } else {
        this.triggerNonAttackTrait(cast.element, px, py, 200, mods, enemies, callbacks);
      }
      return;
    }

    const elemDamageMul = cast.element === 'metal' ? mods.metalDamageMul : 1;
    const swordMul = def.form === 'sword_rain' || def.form === 'flying_sword' ? mods.swordDamageMul : 1;
    const guardMul = def.role === 'guard' ? mods.guardBonusMul : 1;
    const rawDamage = calcArtifactDamage(def, cast.tier, cast.damageMul, playerDamageMul * elemDamageMul * swordMul * guardMul);
    const damage = Math.round(rawDamage * cast.aoeBonusMul * powerScale);
    const meta = ELEMENT_META[cast.element];

    const token: CastToken = {
      element: cast.element,
      tier: cast.tier,
      role: def.role,
      armedAnnihilate: cast.armedAnnihilate,
      pressure: cast.pressure,
      bulletClear: cast.element === 'metal' || cast.inheritedBulletClear,
      burnOnHit: cast.element === 'fire' || cast.inheritedBurn,
      woodHealCap: 4 + mods.woodHealCapBonus,
      woodHealed: 0,
      colorHex: meta.hex,
      colorCss: meta.css,
      consumed: false,
    };

    const hitFn = (enemy: EnemyInstance, dmg: number, fx: number, fy: number, kb: number, t: CastToken): void =>
      this.hitEnemy(enemy, dmg, fx, fy, kb, t, mods, enemies, callbacks);

    switch (def.form) {
      case 'sword_rain':
        this.execSwordRain(def, cast, px, py, damage, token, enemies);
        return;
      case 'qi_ring':
        this.execQiRing(def, cast, px, py, damage, token, enemies);
        return;
      case 'heaven_smite':
        this.execHeavenSmite(def, cast, px, py, damage, token, mods, enemies, callbacks, hitFn);
        return;
      case 'flying_sword':
        this.projectiles.spawnFlyingSword(def, px, py, damage, cast.areaMul, token, enemies, mods.metalClearMul);
        return;
      case 'spirit_chain':
        this.execSpiritChain(def, cast, px, py, damage, token, mods, enemies, hitFn);
        return;
      case 'bagua_array':
        this.persistent.spawnBagua(px, py, def.arcOrRadius * cast.areaMul, damage, def.knockback, (def.durationMs ?? 2500) * mods.controlDurationMul, def.tickIntervalMs ?? 480, def.slowFactor ?? 0.5, cast.tier >= 3 || token.bulletClear, cast.tier >= 4, token);
        return;
      case 'mystic_shield':
        this.execMysticShield(def, cast, px, py, token, mods, enemies, callbacks);
        return;
      case 'spirit_whisk':
        this.execSpiritWhisk(def, cast, px, py, damage, token, mods, enemies, callbacks);
        return;
      case 'return_origin':
        this.execReturnOrigin(def, cast, px, py, mods, enemies, callbacks);
        return;
      case 'soul_palm':
        this.execSoulPalm(def, cast, px, py, damage, token, mods, enemies, callbacks);
        return;
      case 'taiji_turn':
        this.execTaijiTurn(def, cast, px, py, damage, token, mods, enemies, callbacks);
        return;
    }
  }

  update(dtMs: number, dt: number, px: number, py: number, pickupRadius: number, mods: XinfaModifiers, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    if (this.slashTimerMs > 0) {
      this.slashTimerMs -= dtMs;
      if (this.slashTimerMs <= 0) this.slashGraphics.clear();
    }
    const hitFn = (enemy: EnemyInstance, dmg: number, fx: number, fy: number, kb: number, t: CastToken): void =>
      this.hitEnemy(enemy, dmg, fx, fy, kb, t, mods, enemies, callbacks);

    this.projectiles.update(dtMs, dt, px, py, enemies, hitFn, (cx, cy, dmg, t) => {
      this.spawnRingVfx(cx, cy, 130, t.colorHex, 0.25, 0xffffff, 200);
      for (const e of enemies.queryCircle(cx, cy, 130)) hitFn(e, dmg, cx, cy, 260, t);
    });

    this.persistent.update(dtMs, dt, px, py, pickupRadius, enemies, hitFn, (x, y, r, fc, fa, sc, dur) =>
      this.spawnRingVfx(x, y, r, fc, fa, sc, dur), callbacks.onHeal, callbacks.onBulletCleared);
  }

  clearAll(): void {
    this.slashTimerMs = 0;
    this.slashGraphics.clear();
    this.projectiles.clearAll();
    this.persistent.clearAll();
    this.pixelVfx.clearAll();
    for (const r of this.vfxRings) { this.scene.tweens?.killTweensOf(r); r.setVisible(false); }
  }

  private execSwordRain(def: ArtifactDef, cast: CycleCastEvent, px: number, py: number, damage: number, token: CastToken, enemies: EnemyManager): void {
    const center = findNearest(px, py, enemies.active, def.range) ?? { x: px + 90, y: py };
    const count = 3 + cast.pressure;
    const scatter = cast.tier >= 4 ? 130 : 72;
    const hitRadius = def.arcOrRadius * cast.areaMul * (cast.tier >= 4 ? 1.45 : 1);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count;
      const dist = i === 0 ? 0 : scatter * (0.5 + 0.45 * ((i % 2) + 0.5));
      this.persistent.spawnSwordDrop(center.x + Math.cos(ang) * dist, center.y + Math.sin(ang) * dist, hitRadius, damage, def.knockback, (def.delayMs ?? 260) + i * 45, cast.tier >= 3, token);
    }
  }

  private execQiRing(def: ArtifactDef, cast: CycleCastEvent, px: number, py: number, damage: number, token: CastToken, enemies: EnemyManager): void {
    const r = def.arcOrRadius * cast.areaMul;
    if (token.element === 'water') enemies.slowBulletsInRadius(px, py, r * 1.15, 0.5, 1100);
    this.pixelVfx.play('thunderclap', px, py, { tint: token.colorHex, scale: Math.max(0.75, r / 155) });
    this.persistent.spawnQiRing(px, py, r, damage, def.knockback, cast.tier >= 3, cast.tier >= 4, token);
  }

  private execHeavenSmite(def: ArtifactDef, cast: CycleCastEvent, px: number, py: number, damage: number, token: CastToken, mods: XinfaModifiers, enemies: EnemyManager, callbacks: AttackCallbacks, hitFn: (e: EnemyInstance, d: number, fx: number, fy: number, kb: number, t: CastToken) => void): void {
    const first = enemies.findPriorityTarget(px, py, def.range, 'shooter_first');
    if (!first) return;
    const targets: EnemyInstance[] = [first];
    if (cast.tier >= 3) {
      const visited = new Set<number>([first.id]);
      let cur: EnemyInstance | null = first;
      for (let i = 0; i < (def.bounceCount ?? 2); i++) {
        const next: EnemyInstance | null = findBounceTarget<EnemyInstance>(cur.x, cur.y, enemies.active, def.bounceRange ?? 210, visited);
        if (!next) break;
        visited.add(next.id); targets.push(next); cur = next;
      }
    }
    const r = def.arcOrRadius * cast.areaMul;
    for (const t of targets) {
      this.persistent.drawPolylineBeam([{ x: t.x, y: ARENA.top }, { x: t.x, y: t.y }], token.colorHex, 10, 220);
      this.spawnRingVfx(t.x, t.y, r, token.colorHex, 0.35, 0xffffff, 220);
      this.pixelVfx.play('lightning_strike', t.x, t.y, { tint: token.colorHex, scale: Math.max(0.8, r / 72) });
      if (token.bulletClear && enemies.clearBulletsInRadius(t.x, t.y, r * mods.metalClearMul) > 0) callbacks.onBulletCleared(t.x, t.y);
      for (const e of enemies.queryCircle(t.x, t.y, r)) hitFn(e, damage, t.x, t.y, def.knockback, token);
      if (cast.tier >= 4) this.persistent.spawnDamagePool(t.x, t.y, r * 0.9, Math.max(6, Math.round(damage * 0.35)), 1500, 420, token);
    }
  }

  private execSpiritChain(def: ArtifactDef, cast: CycleCastEvent, px: number, py: number, damage: number, token: CastToken, mods: XinfaModifiers, enemies: EnemyManager, hitFn: (e: EnemyInstance, d: number, fx: number, fy: number, kb: number, t: CastToken) => void): void {
    const first = findNearest(px, py, enemies.active, def.range);
    if (!first) return;
    const visited = new Set<number>([first.id]);
    const picked: EnemyInstance[] = [first];
    const maxExtra = cast.tier >= 3 ? 4 : 2;
    let cur = first;
    for (let i = 0; i < maxExtra; i++) {
      const next = findBounceTarget<EnemyInstance>(cur.x, cur.y, enemies.active, def.bounceRange ?? 210, visited);
      if (!next) break;
      visited.add(next.id); picked.push(next); cur = next;
    }
    const cx = picked.reduce((s, e) => s + e.x, 0) / picked.length;
    const cy = picked.reduce((s, e) => s + e.y, 0) / picked.length;
    const rootMs = ((cast.tier >= 3 ? 1000 : def.rootMs ?? 600)) * mods.controlDurationMul;
    const pts = picked.map((e) => ({ x: e.x, y: e.y }));
    this.persistent.drawPolylineBeam([{ x: px, y: py }, ...pts], token.colorHex, 5, 220);
    for (const e of picked.slice(0, 3)) this.pixelVfx.play('root_snare', e.x, e.y, { tint: token.colorHex });
    for (const e of picked) {
      const pulled = clampToArena(cx + (e.x - cx) * 0.32, cy + (e.y - cy) * 0.32, e.radius, ARENA);
      e.x = pulled.x; e.y = pulled.y;
      applyRoot(e.status, rootMs);
      if (cast.tier >= 4) applyVuln(e.status, 2500 * mods.controlDurationMul);
      hitFn(e, damage, px, py, 0, token);
    }
  }

  private execMysticShield(def: ArtifactDef, cast: CycleCastEvent, px: number, py: number, token: CastToken, mods: XinfaModifiers, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    const shieldVal = Math.round(((def.shieldAmount ?? 14) + cast.pressure * 4) * (1 + (cast.tier - 1) * 0.45) * mods.guardBonusMul * mods.earthShieldMul);
    callbacks.onAddShield({ amount: shieldVal, fromMystic: true, slotIndex: cast.slotIndex, deflectBullets: cast.tier >= 3, breakShockwave: cast.tier >= 4 });
    this.spawnRingVfx(px, py, 58, token.colorHex, 0.28, 0xffffff, 240);
    this.pixelVfx.play('divine_shield', px, py, { tint: token.colorHex });
    this.triggerNonAttackTrait(cast.element, px, py, def.range, mods, enemies, callbacks);
  }

  private execSpiritWhisk(def: ArtifactDef, cast: CycleCastEvent, px: number, py: number, damage: number, token: CastToken, mods: XinfaModifiers, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    const range = def.range * cast.areaMul;
    const arcRad = cast.tier >= 3 ? Math.PI : def.arcOrRadius;
    const bulletTarget = enemies.findNearestBullet(px, py, range * 1.4);
    const enemyTarget = bulletTarget ?? findNearest(px, py, enemies.active, range * 1.4);
    const angle = enemyTarget ? Math.atan2(enemyTarget.y - py, enemyTarget.x - px) : 0;
    this.drawSlashArc(px, py, range, angle, arcRad, token.colorHex);
    this.pixelVfx.play('double_slash', px + Math.cos(angle) * 44, py + Math.sin(angle) * 44, { tint: token.colorHex, rotation: angle, scale: Math.max(0.9, range / 170) });
    const reflected: ReflectedBulletSeed[] = [];
    const cleared = enemies.clearBulletsInSector(px, py, angle, arcRad, range * (token.bulletClear ? mods.metalClearMul : 1), cast.tier >= 4 ? reflected : undefined);
    if (cleared > 0) callbacks.onBulletCleared(px, py);
    if (cast.tier >= 4 && reflected.length > 0) this.projectiles.spawnReflectedBullets(reflected, Math.max(12, damage), token);
    for (const e of enemies.queryCircle(px, py, range)) {
      if (inSector(px, py, angle, arcRad, range, e.x, e.y, e.radius)) this.hitEnemy(e, damage, px, py, def.knockback, token, mods, enemies, callbacks);
    }
  }

  private execReturnOrigin(def: ArtifactDef, cast: CycleCastEvent, px: number, py: number, mods: XinfaModifiers, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    const overheal = cast.tier >= 4;
    const immediate = Math.round(((def.healAmount ?? 4) + cast.pressure * 1.5) * (1 + (cast.tier - 1) * 0.3) * mods.healMul);
    callbacks.onHeal(immediate, overheal);
    const dewCount = cast.tier >= 3 ? 2 : 1;
    const dewHeal = Math.round((5 + cast.tier * 2 + cast.pressure) * mods.healMul);
    for (let i = 0; i < dewCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      this.persistent.spawnSpiritDew(px + Math.cos(ang) * 95, py + Math.sin(ang) * 95, dewHeal, overheal);
    }
    this.spawnRingVfx(px, py, 50, 0x34d399, 0.28, 0xffffff, 200);
    this.pixelVfx.play('heal', px, py);
    this.triggerNonAttackTrait(cast.element, px, py, def.range, mods, enemies, callbacks);
  }

  private execSoulPalm(def: ArtifactDef, cast: CycleCastEvent, px: number, py: number, damage: number, token: CastToken, mods: XinfaModifiers, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    const range = def.range * cast.areaMul * (cast.tier >= 3 ? 1.4 : 1);
    const arc = cast.tier >= 3 ? Math.PI * 1.2 : def.arcOrRadius;
    const nearest = findNearest(px, py, enemies.active, range * 1.3);
    const angle = nearest ? Math.atan2(nearest.y - py, nearest.x - px) : 0;
    this.drawSlashArc(px, py, range, angle, arc, token.colorHex);
    this.pixelVfx.play('double_slash', px + Math.cos(angle) * 38, py + Math.sin(angle) * 38, { tint: token.colorHex, rotation: angle, scale: Math.max(0.85, range / 135) });
    let hits = 0;
    let kills = 0;
    for (const e of enemies.queryCircle(px, py, range)) {
      if (!inSector(px, py, angle, arc, range, e.x, e.y, e.radius)) continue;
      hits++;
      const aliveBefore = e.active;
      this.hitEnemy(e, damage, px, py, def.knockback, token, mods, enemies, callbacks);
      if (aliveBefore && !e.active) kills++;
    }
    const healPerHit = Math.round((def.healAmount ?? 1) * mods.healMul);
    const hitHeal = Math.min(6, hits) * healPerHit + (cast.tier >= 4 ? kills * 2 : 0);
    if (hitHeal > 0) callbacks.onHeal(hitHeal, false);
  }

  private execTaijiTurn(def: ArtifactDef, cast: CycleCastEvent, px: number, py: number, damage: number, token: CastToken, mods: XinfaModifiers, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    const r = def.arcOrRadius;
    this.spawnRingVfx(px, py, r, token.colorHex, 0.22, 0xffffff, 200);
    this.pixelVfx.play('rune_circle', px, py, { tint: token.colorHex, scale: 0.9 });
    for (const e of enemies.queryCircle(px, py, r)) this.hitEnemy(e, damage, px, py, def.knockback, token, mods, enemies, callbacks);
    if (mods.taijiShield > 0) callbacks.onAddShield({ amount: mods.taijiShield });
    if (cast.retriggerPrevElement) this.triggerNonAttackTrait(cast.retriggerPrevElement, px, py, 190, mods, enemies, callbacks);
  }

  private triggerNonAttackTrait(element: Element, px: number, py: number, range: number, mods: XinfaModifiers, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    if (element === 'water') enemies.slowBulletsInRadius(px, py, range * 1.4, 0.5, 1600);
    else if (element === 'wood') callbacks.onHeal(Math.max(2, Math.round(3 * mods.healMul)), false);
    else if (element === 'earth') callbacks.onAddShield({ amount: Math.round(7 * mods.earthShieldMul) });
  }

  private hitEnemy(enemy: EnemyInstance, damage: number, fromX: number, fromY: number, knockback: number, token: CastToken, mods: XinfaModifiers, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    const hitX = enemy.x;
    const hitY = enemy.y;
    const dx = hitX - fromX;
    const dy = hitY - fromY;
    const len = Math.hypot(dx, dy) || 1;

    if (token.bulletClear && enemies.clearBulletsInRadius(hitX, hitY, 52 * mods.metalClearMul) > 0) callbacks.onBulletCleared(hitX, hitY);
    if (token.element === 'water') {
      applySlow(enemy.status, 0.65, 1500 * mods.controlDurationMul);
      enemies.slowBulletsInRadius(hitX, hitY, 85, 0.5, 1200);
    } else if (token.element === 'wood' && token.woodHealed < token.woodHealCap) {
      const healStep = Math.max(1, Math.round(mods.healMul));
      token.woodHealed += healStep;
      callbacks.onHeal(healStep, false);
    }
    if (token.burnOnHit) applyBurn(enemy.status, (5 + token.tier * 3) * mods.burnDamageMul, 3000);

    const finalKb = token.element === 'earth' ? knockback * 1.4 : knockback;
    enemies.damage(enemy, damage, fromX, fromY, finalKb, callbacks.onKill, mods.waterSlowedBonus);

    callbacks.onHit({ x: hitX, y: hitY, dirX: dx / len, dirY: dy / len, damage, pressure: token.pressure, colorHex: token.colorHex, colorCss: token.colorCss });
    if (token.armedAnnihilate && !token.consumed) {
      token.consumed = true;
      callbacks.onAnnihilate(hitX, hitY, token.element);
    }
  }

  private drawSlashArc(px: number, py: number, radius: number, angle: number, arcRad: number, color: number): void {
    this.slashGraphics.clear().fillStyle(color, 0.28).lineStyle(4, 0xffffff, 0.9).beginPath();
    this.slashGraphics.moveTo(px, py).arc(px, py, radius, angle - arcRad / 2, angle + arcRad / 2, false).closePath().fillPath().strokePath();
    this.slashTimerMs = 120;
  }

  spawnRingVfx(x: number, y: number, radius: number, fillColor: number, fillAlpha: number, strokeColor: number, durationMs: number): void {
    const ring = this.vfxRings[this.vfxCursor];
    this.vfxCursor = (this.vfxCursor + 1) % MAX_VFX_RINGS;
    this.scene.tweens.killTweensOf(ring);
    ring.setPosition(x, y).setRadius(radius).setFillStyle(fillColor, fillAlpha).setStrokeStyle(3, strokeColor, 0.95).setScale(0.35).setAlpha(1).setVisible(true);
    this.scene.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: durationMs, onComplete: () => ring.setVisible(false) });
  }
}
