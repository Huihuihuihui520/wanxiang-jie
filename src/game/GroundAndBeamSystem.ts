// 地面留场像素精灵（蒸爆/滞灵渊/星陨焦坑/剑痕）、抛物落星(S06)、光束/闪电/缚灵索链及灵露拾取

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { SKILL_MECHANIC_PARAMS } from '../data/skillParams';
import { computeAreaVfxScale, VFX_BY_ID, type VfxId } from '../data/vfxCatalog';
import { clampToArena } from '../systems/arena';
import { applyBurn, applySlow } from '../systems/enemyStatus';
import { distPointToSegmentSq } from '../systems/geometry';
import { distanceSq } from '../systems/vec';
import type { AttackCallbacks, CastToken, HitEnemyFn } from './AttackTypes';
import type { EnemyManager } from './EnemyManager';
import { applySpriteVfx, type PixelVfxManager } from './PixelVfxManager';

export type GroundZoneKind = 'steam' | 'mire' | 'crater' | 'scar';
export type BeamVisualStyle = 'beam' | 'chain' | 'lightning';

const ZONE_VFX_MAP: Record<GroundZoneKind, VfxId> = {
  steam: 'fx_zone_steam',
  mire: 'fx_zone_mire',
  crater: 'fx_zone_crater',
  scar: 'fx_sword_scar',
};

interface GroundZone {
  active: boolean;
  kind: GroundZoneKind;
  x: number;
  y: number;
  x2: number;
  y2: number;
  radius: number;
  lifeMs: number;
  tickMs: number;
  tickIntervalMs: number;
  damage: number;
  readonly sprite: Phaser.GameObjects.Sprite;
}

interface LobStar {
  active: boolean;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  elapsedMs: number;
  durationMs: number;
  radius: number;
  damage: number;
  knockback: number;
  canSecondBounce: boolean;
  token: CastToken;
  readonly body: Phaser.GameObjects.Sprite;
  readonly aimOutline: Phaser.GameObjects.Arc;
}

interface BeamEffect {
  active: boolean;
  lifeMs: number;
  maxLifeMs: number;
  readonly gfx: Phaser.GameObjects.Graphics;
}

interface DelayedBeamBlast {
  active: boolean;
  delayMs: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  halfWidth: number;
  damage: number;
  token: CastToken;
}

interface DewPickup {
  active: boolean;
  kind: 'heal' | 'blood';
  x: number;
  y: number;
  healAmount: number;
  speedBuff: number;
  lifeMs: number;
  readonly visual: Phaser.GameObjects.Sprite;
}

export class GroundAndBeamSystem {
  private readonly zones: GroundZone[] = [];
  private readonly lobs: LobStar[] = [];
  private readonly beams: BeamEffect[] = [];
  private readonly delayedBlasts: DelayedBeamBlast[] = [];
  private readonly dews: DewPickup[] = [];
  private zoneCursor = 0;
  private beamCursor = 0;

  constructor(scene: Phaser.Scene, private readonly pixelVfx?: PixelVfxManager) {
    for (let i = 0; i < LIMITS.maxGroundZones; i++) {
      const sprite = scene.add.sprite(0, 0, VFX_BY_ID.fx_zone_steam.key, 0).setDepth(DEPTH.domainGround).setVisible(false);
      this.zones.push({ active: false, kind: 'steam', x: 0, y: 0, x2: 0, y2: 0, radius: 80, lifeMs: 0, tickMs: 0, tickIntervalMs: 350, damage: 0, sprite });
    }
    for (let i = 0; i < 12; i++) {
      const body = scene.add.sprite(0, 0, VFX_BY_ID.proj_meteor.key, 0).setDepth(DEPTH.playerVfx + 1).setVisible(false);
      const aimOutline = scene.add.circle(0, 0, 82, 0x000000, 0).setStrokeStyle(1.5, 0xff7a26, 0.55).setDepth(DEPTH.domainGround).setVisible(false);
      this.lobs.push({ active: false, sx: 0, sy: 0, tx: 0, ty: 0, elapsedMs: 0, durationMs: 450, radius: 82, damage: 20, knockback: 260, canSecondBounce: false, token: null as unknown as CastToken, body, aimOutline });
    }
    for (let i = 0; i < 20; i++) {
      this.beams.push({ active: false, lifeMs: 0, maxLifeMs: 220, gfx: scene.add.graphics().setDepth(DEPTH.playerVfx).setVisible(false) });
      this.delayedBlasts.push({ active: false, delayMs: 0, x1: 0, y1: 0, x2: 0, y2: 0, halfWidth: 8, damage: 10, token: null as unknown as CastToken });
    }
    for (let i = 0; i < LIMITS.maxSpiritDews + LIMITS.maxBloodDews; i++) {
      const visual = scene.add.sprite(0, 0, VFX_BY_ID.pickup_dew.key, 0).setDepth(DEPTH.orbs + 1).setVisible(false);
      this.dews.push({ active: false, kind: 'heal', x: 0, y: 0, healAmount: 3, speedBuff: 0, lifeMs: 0, visual });
    }
  }

  spawnZone(kind: GroundZoneKind, x: number, y: number, radius: number, lifeMs: number, tickIntervalMs: number, damage: number, colorHex: number, x2 = x, y2 = y): void {
    const z = this.zones[this.zoneCursor];
    this.zoneCursor = (this.zoneCursor + 1) % this.zones.length;
    z.active = true; z.kind = kind; z.x = x; z.y = y; z.x2 = x2; z.y2 = y2;
    z.radius = radius; z.lifeMs = lifeMs; z.tickMs = 0; z.tickIntervalMs = tickIntervalMs; z.damage = damage;
    const vfxId = ZONE_VFX_MAP[kind];
    applySpriteVfx(z.sprite, vfxId, kind === 'scar' ? colorHex : undefined);
    z.sprite.setPosition(x, y).setScale(computeAreaVfxScale(radius, VFX_BY_ID[vfxId])).setAlpha(0.95).setVisible(true);
  }

  checkMireBoost(x: number, y: number): boolean {
    for (const z of this.zones) {
      if (z.active && z.kind === 'mire' && distanceSq(x, y, z.x, z.y) <= z.radius * z.radius) return true;
    }
    return false;
  }

  spawnLobStar(sx: number, sy: number, tx: number, ty: number, radius: number, damage: number, knockback: number, canSecondBounce: boolean, token: CastToken): void {
    const slot = this.lobs.find((l) => !l.active);
    if (!slot) return;
    const c = clampToArena(tx, ty, 24, ARENA);
    slot.active = true; slot.sx = sx; slot.sy = sy; slot.tx = c.x; slot.ty = c.y;
    slot.elapsedMs = 0; slot.durationMs = SKILL_MECHANIC_PARAMS.S06.lobFlightMs;
    slot.radius = radius; slot.damage = damage; slot.knockback = knockback;
    slot.canSecondBounce = canSecondBounce; slot.token = token;
    applySpriteVfx(slot.body, 'proj_meteor', token.colorHex);
    slot.body.setPosition(sx, sy).setScale(0.95).setVisible(true);
    slot.aimOutline.setPosition(c.x, c.y).setRadius(radius).setStrokeStyle(1.5, token.colorHex, 0.55).setVisible(true);
  }

  drawBeam(points: readonly { x: number; y: number }[], colorHex: number, width: number, holdMs: number, style: BeamVisualStyle = 'beam'): void {
    if (points.length < 2) return;
    const b = this.beams[this.beamCursor];
    this.beamCursor = (this.beamCursor + 1) % this.beams.length;
    b.active = true; b.lifeMs = holdMs; b.maxLifeMs = holdMs;
    const g = b.gfx.clear().setAlpha(1).setVisible(true);

    if (style === 'lightning') {
      g.lineStyle(width * 1.9, colorHex, 0.45).beginPath().moveTo(points[0].x, points[0].y);
      const pts: { x: number; y: number }[] = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const ax = points[i - 1].x; const ay = points[i - 1].y;
        const bx = points[i].x; const by = points[i].y;
        const nx = -(by - ay); const ny = bx - ax;
        const d = Math.hypot(nx, ny) || 1;
        const jag = (i % 2 === 0 ? 1 : -1) * 14;
        pts.push({ x: (ax + bx) * 0.5 + (nx / d) * jag, y: (ay + by) * 0.5 + (ny / d) * jag }, points[i]);
      }
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.strokePath().lineStyle(Math.max(2, width * 0.5), 0xffffff, 0.98).strokePath();
      return;
    }

    g.lineStyle(width * 1.45, colorHex, 0.28).beginPath().moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.strokePath().lineStyle(width, colorHex, 0.78).strokePath()
      .lineStyle(Math.max(2, width * 0.36), 0xffffff, 0.95).strokePath();

    if (style === 'chain') {
      g.fillStyle(0xffffff, 0.92);
      for (const p of points) g.fillCircle(p.x, p.y, 4);
    }
  }

  scheduleDelayedBeamBlast(x1: number, y1: number, x2: number, y2: number, halfWidth: number, damage: number, delayMs: number, token: CastToken): void {
    const slot = this.delayedBlasts.find((d) => !d.active);
    if (!slot) return;
    slot.active = true; slot.delayMs = delayMs; slot.x1 = x1; slot.y1 = y1; slot.x2 = x2; slot.y2 = y2;
    slot.halfWidth = halfWidth; slot.damage = damage; slot.token = token;
  }

  spawnDew(kind: 'heal' | 'blood', x: number, y: number, healAmount: number, lifeMs: number, speedBuff = 0): void {
    const cap = kind === 'heal' ? LIMITS.maxSpiritDews : LIMITS.maxBloodDews;
    const activeSame = this.dews.filter((d) => d.active && d.kind === kind);
    if (activeSame.length >= cap) { activeSame[0].active = false; activeSame[0].visual.setVisible(false); }
    const slot = this.dews.find((d) => !d.active);
    if (!slot) return;
    const c = clampToArena(x, y, 16, ARENA);
    slot.active = true; slot.kind = kind; slot.x = c.x; slot.y = c.y;
    slot.healAmount = healAmount; slot.speedBuff = speedBuff; slot.lifeMs = lifeMs;
    applySpriteVfx(slot.visual, 'pickup_dew', kind === 'heal' ? 0x4ce07a : 0xf43f5e);
    slot.visual.setPosition(c.x, c.y).setScale(1.15).setVisible(true);
  }

  update(dtMs: number, px: number, py: number, pickupRadius: number, enemies: EnemyManager, hitEnemy: HitEnemyFn, callbacks: AttackCallbacks, onLobSparkBurst: (x: number, y: number, token: CastToken) => void): void {
    this.stepZones(dtMs, enemies, callbacks);
    this.stepLobs(dtMs, enemies, hitEnemy, callbacks, onLobSparkBurst);
    this.stepBeamsAndDelayed(dtMs, enemies, hitEnemy);
    this.stepDews(dtMs, px, py, pickupRadius, callbacks);
  }

  clearAll(): void {
    for (const z of this.zones) { z.active = false; z.sprite.setVisible(false); }
    for (const l of this.lobs) { l.active = false; l.body.setVisible(false); l.aimOutline.setVisible(false); }
    for (const b of this.beams) { b.active = false; b.gfx.clear().setVisible(false); }
    for (const d of this.delayedBlasts) d.active = false;
    for (const dw of this.dews) { dw.active = false; dw.visual.setVisible(false); }
  }

  private stepZones(dtMs: number, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    for (const z of this.zones) {
      if (!z.active) continue;
      z.lifeMs -= dtMs;
      if (z.lifeMs <= 0) { z.active = false; z.sprite.setVisible(false); continue; }
      z.sprite.rotation += 0.25 * (dtMs / 1000);
      z.sprite.setAlpha(Math.min(0.95, z.lifeMs / 400));
      if (z.kind === 'steam') enemies.clearBulletsInRadius(z.x, z.y, z.radius);
      z.tickMs += dtMs;
      if (z.tickMs < z.tickIntervalMs) continue;
      z.tickMs -= z.tickIntervalMs;

      for (const e of enemies.queryCircle(z.x, z.y, z.radius)) {
        if (z.kind === 'steam') applySlow(e.status, 0.6, 500);
        else if (z.kind === 'mire') applySlow(e.status, 0.55, 500);
        else if (z.kind === 'crater') {
          e.status.craterNoResistMs = Math.max(e.status.craterNoResistMs, 600);
          applyBurn(e.status, 1, 1500);
          if (z.damage > 0) enemies.damage(e, z.damage, z.x, z.y, 0, callbacks.onKill, false);
        } else if (z.kind === 'scar' && z.damage > 0) {
          enemies.damage(e, z.damage, z.x, z.y, 0, callbacks.onKill, false);
        }
      }
    }
  }

  private stepLobs(dtMs: number, enemies: EnemyManager, hitEnemy: HitEnemyFn, callbacks: AttackCallbacks, onLobSparkBurst: (x: number, y: number, token: CastToken) => void): void {
    const p6 = SKILL_MECHANIC_PARAMS.S06;
    for (const l of this.lobs) {
      if (!l.active) continue;
      l.elapsedMs += dtMs;
      const u = Math.min(1, l.elapsedMs / l.durationMs);
      const arcLift = Math.sin(u * Math.PI) * 75;
      const curX = l.sx + (l.tx - l.sx) * u;
      const curY = l.sy + (l.ty - l.sy) * u - arcLift;
      const velY = (l.ty - l.sy) - Math.cos(u * Math.PI) * Math.PI * 75;
      l.body.setPosition(curX, curY).setRotation(Math.atan2(velY, l.tx - l.sx)).setScale(1.0 + Math.sin(u * Math.PI) * 0.4);
      if (u < 1) continue;

      l.active = false; l.body.setVisible(false); l.aimOutline.setVisible(false);
      this.pixelVfx?.playArea('fx_star_impact', l.tx, l.ty, l.radius, { tint: l.token.colorHex });
      const hits = enemies.queryCircle(l.tx, l.ty, l.radius);
      for (const e of hits) hitEnemy(e, l.damage, l.tx, l.ty, l.knockback, l.token, false);
      if (hits.length === 0 && !l.canSecondBounce && l.token.batchId) callbacks.onReleaseBatchEntity(l.token.batchId);
      if (l.token.tier >= 3) onLobSparkBurst(l.tx, l.ty, l.token);
      if (l.token.tier >= 4) {
        this.spawnZone('crater', l.tx, l.ty, l.radius * 0.85, p6.tier4CraterDurationMs, p6.tier4CraterTickMs, Math.round(l.token.spiritPower * p6.tier4CraterDmgRatio), l.token.colorHex);
      }
      if (l.canSecondBounce) {
        const ang = Math.atan2(l.ty - l.sy, l.tx - l.sx);
        this.spawnLobStar(l.tx, l.ty, l.tx + Math.cos(ang) * p6.secondBounceDistPx, l.ty + Math.sin(ang) * p6.secondBounceDistPx, l.radius * 0.8, Math.round(l.damage * p6.secondBounceDmgRatio), l.knockback * 0.75, false, l.token);
      }
    }
  }

  private stepBeamsAndDelayed(dtMs: number, enemies: EnemyManager, hitEnemy: HitEnemyFn): void {
    for (const b of this.beams) {
      if (!b.active) continue;
      b.lifeMs -= dtMs;
      if (b.lifeMs <= 0) { b.active = false; b.gfx.clear().setVisible(false); continue; }
      b.gfx.setAlpha(b.lifeMs / b.maxLifeMs);
    }
    for (const d of this.delayedBlasts) {
      if (!d.active) continue;
      d.delayMs -= dtMs;
      if (d.delayMs > 0) continue;
      d.active = false;
      this.drawBeam([{ x: d.x1, y: d.y1 }, { x: d.x2, y: d.y2 }], d.token.colorHex, d.halfWidth * 2, 180, 'beam');
      for (const e of enemies.active) {
        if (!e.active) continue;
        const r = d.halfWidth + e.radius;
        if (distPointToSegmentSq(e.x, e.y, d.x1, d.y1, d.x2, d.y2) <= r * r) hitEnemy(e, d.damage, d.x1, d.y1, 80, d.token, false);
      }
    }
  }

  private stepDews(dtMs: number, px: number, py: number, pickupRadius: number, callbacks: AttackCallbacks): void {
    const pullR2 = pickupRadius * pickupRadius;
    for (const d of this.dews) {
      if (!d.active) continue;
      d.lifeMs -= dtMs;
      if (d.lifeMs <= 0) { d.active = false; d.visual.setVisible(false); continue; }
      const dist2 = distanceSq(d.x, d.y, px, py);
      if (dist2 <= 24 * 24) {
        d.active = false; d.visual.setVisible(false);
        this.pixelVfx?.play('collect_burst', d.x, d.y, { tint: d.kind === 'heal' ? 0x4ce07a : 0xf43f5e });
        callbacks.onHeal(d.healAmount, true);
        if (d.speedBuff > 0) callbacks.onApplySpeedBuff(d.speedBuff, SKILL_MECHANIC_PARAMS.S13.tier3DewSpeedBoostMs);
        continue;
      }
      if (dist2 <= pullR2) {
        const dist = Math.sqrt(dist2) || 1;
        d.x += ((px - d.x) / dist) * 340 * (dtMs / 1000);
        d.y += ((py - d.y) / dist) * 340 * (dtMs / 1000);
        d.visual.setPosition(d.x, d.y);
      }
    }
  }
}
