// 可部署场域与环绕护体管理器：S08 玄镜轮、S10 太阴涡、S15 星轨仪（含 B01 自然到期自爆）与 S12 玄甲环盾片

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { SKILL_MECHANIC_PARAMS } from '../data/skillParams';
import type { Element } from '../data/types';
import { isOutsideArena } from '../systems/arena';
import { distPointToSegmentSq } from '../systems/geometry';
import { findNearest } from '../systems/targeting';
import { distanceSq } from '../systems/vec';
import type { AttackCallbacks, CastToken, HitEnemyFn, RingVfxFn } from './AttackTypes';
import type { EnemyManager } from './EnemyManager';
import type { PlayPixelVfxFn } from './PixelVfxManager';

export interface MirrorField {
  active: boolean;
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  nx: number;
  ny: number;
  halfWidth: number;
  lifeMs: number;
  absorbCount: number;
  token: CastToken;
  readonly bar: Phaser.GameObjects.Rectangle;
}

export interface VortexField {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pullRadius: number;
  absorbCap: number;
  swallowedCount: number;
  damage: number;
  lifeMs: number;
  wallSlideDir: number;
  token: CastToken;
  readonly core: Phaser.GameObjects.Arc;
  readonly aura: Phaser.GameObjects.Arc;
}

export interface TurretField {
  active: boolean;
  x: number;
  y: number;
  lifeMs: number;
  damage: number;
  pressure: number;
  tetherTickMs: number;
  token: CastToken;
  readonly body: Phaser.GameObjects.Rectangle;
}

export interface OrbitPlate {
  active: boolean;
  angle: number;
  damage: number;
  token: CastToken;
  readonly body: Phaser.GameObjects.Rectangle;
}

export type SpawnDerivedBoltFn = (
  x: number,
  y: number,
  ang: number,
  speed: number,
  damage: number,
  pierce: number,
  element: Element,
  colorHex: number,
  homing?: boolean,
) => void;

export class DeployableSystem {
  readonly mirrors: MirrorField[] = [];
  readonly vortices: VortexField[] = [];
  readonly turrets: TurretField[] = [];
  readonly plates: OrbitPlate[] = [];
  private readonly tetherGfx: Phaser.GameObjects.Graphics;
  private nextMirrorId = 1;

  constructor(scene: Phaser.Scene, private readonly playVfx?: PlayPixelVfxFn) {
    this.tetherGfx = scene.add.graphics().setDepth(DEPTH.playerVfx);
    for (let i = 0; i < LIMITS.maxMirrors; i++) {
      const bar = scene.add.rectangle(0, 0, 8, 64, 0x3cc8f5, 0.85).setStrokeStyle(2, 0xffffff, 1).setDepth(DEPTH.playerVfx).setVisible(false);
      this.mirrors.push({ active: false, id: 0, x: 0, y: 0, vx: 0, vy: 0, nx: 1, ny: 0, halfWidth: 32, lifeMs: 0, absorbCount: 0, token: null as unknown as CastToken, bar });
    }
    for (let i = 0; i < LIMITS.maxVortices; i++) {
      const aura = scene.add.circle(0, 0, 110, 0x312e81, 0.14).setStrokeStyle(1.5, 0x818cf8, 0.7).setDepth(DEPTH.domainGround).setVisible(false);
      const core = scene.add.circle(0, 0, 34, 0x1e1b4b, 0.9).setStrokeStyle(2.5, 0xc084fc, 1).setDepth(DEPTH.playerVfx).setVisible(false);
      this.vortices.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, pullRadius: 110, absorbCap: 12, swallowedCount: 0, damage: 20, lifeMs: 0, wallSlideDir: 1, token: null as unknown as CastToken, core, aura });
    }
    for (let i = 0; i < LIMITS.maxTurrets; i++) {
      const body = scene.add.rectangle(0, 0, 22, 22, 0xf6c84c, 0.9).setStrokeStyle(2, 0xffffff, 1).setDepth(DEPTH.playerVfx).setVisible(false);
      this.turrets.push({ active: false, x: 0, y: 0, lifeMs: 0, damage: 12, pressure: 0, tetherTickMs: 0, token: null as unknown as CastToken, body });
    }
    for (let i = 0; i < 6; i++) {
      const body = scene.add.rectangle(0, 0, 14, 14, 0xc88f52, 0.95).setStrokeStyle(2, 0xffffff, 1).setDepth(DEPTH.playerVfx).setVisible(false);
      this.plates.push({ active: false, angle: 0, damage: 15, token: null as unknown as CastToken, body });
    }
  }

  spawnMirror(x: number, y: number, angle: number, halfWidth: number, lifeMs: number, token: CastToken): void {
    const slot = this.mirrors.find((m) => !m.active) ?? this.mirrors[0];
    slot.active = true; slot.id = this.nextMirrorId++;
    slot.x = x; slot.y = y;
    const spd = 55;
    slot.nx = Math.cos(angle); slot.ny = Math.sin(angle);
    slot.vx = slot.nx * spd; slot.vy = slot.ny * spd;
    slot.halfWidth = halfWidth; slot.lifeMs = lifeMs; slot.absorbCount = 0; slot.token = token;
    slot.bar.setPosition(x, y).setSize(8, halfWidth * 2).setRotation(angle).setFillStyle(token.colorHex, 0.85).setVisible(true);
  }

  spawnVortex(x: number, y: number, angle: number, pullRadius: number, absorbCap: number, damage: number, lifeMs: number, token: CastToken): void {
    const slot = this.vortices.find((v) => !v.active) ?? this.vortices[0];
    slot.active = true; slot.x = x; slot.y = y;
    slot.vx = Math.cos(angle) * 85; slot.vy = Math.sin(angle) * 85;
    slot.pullRadius = pullRadius; slot.absorbCap = absorbCap; slot.swallowedCount = 0;
    slot.damage = damage; slot.lifeMs = lifeMs; slot.token = token;
    slot.core.setPosition(x, y).setStrokeStyle(2.5, token.colorHex, 1).setVisible(true);
    slot.aura.setPosition(x, y).setRadius(pullRadius).setStrokeStyle(1.5, token.colorHex, 0.65).setVisible(true);
  }

  /** B01: 主动覆盖旧炮台时不触发 4 阶自爆，仅自然到期自爆 */
  spawnTurret(x: number, y: number, lifeMs: number, damage: number, pressure: number, token: CastToken): void {
    const slot = this.turrets.find((t) => !t.active) ?? this.turrets[0];
    slot.active = true; slot.x = x; slot.y = y; slot.lifeMs = lifeMs;
    slot.damage = damage; slot.pressure = pressure; slot.tetherTickMs = 0; slot.token = token;
    slot.body.setPosition(x, y).setFillStyle(token.colorHex, 0.9).setVisible(true);
  }

  consumeAndListOldPlates(px: number, py: number): { x: number; y: number; damage: number; token: CastToken }[] {
    const out: { x: number; y: number; damage: number; token: CastToken }[] = [];
    const r = SKILL_MECHANIC_PARAMS.S12.orbitAngularSpeedRadPerSec > 0 ? 52 : 52;
    for (const p of this.plates) {
      if (!p.active) continue;
      out.push({ x: px + Math.cos(p.angle) * r, y: py + Math.sin(p.angle) * r, damage: p.damage, token: p.token });
      p.active = false; p.body.setVisible(false);
    }
    return out;
  }

  spawnOrbitPlates(count: number, damage: number, token: CastToken): void {
    for (let i = 0; i < Math.min(count, this.plates.length); i++) {
      const slot = this.plates[i];
      slot.active = true; slot.angle = (Math.PI * 2 * i) / count; slot.damage = damage; slot.token = token;
      slot.body.setFillStyle(token.colorHex, 0.95).setVisible(true);
    }
  }

  fireAllTurrets(enemies: EnemyManager, spawnBolt: SpawnDerivedBoltFn): void {
    for (const t of this.turrets) {
      if (!t.active) continue;
      const target = findNearest(t.x, t.y, enemies.active, 620);
      if (!target) continue;
      const ang = Math.atan2(target.y - t.y, target.x - t.x);
      const shots = t.pressure >= SKILL_MECHANIC_PARAMS.S15.pressureDualShotThreshold ? 2 : 1;
      for (let i = 0; i < shots; i++) {
        const offset = shots === 2 ? (i === 0 ? -0.09 : 0.09) : 0;
        spawnBolt(t.x, t.y, ang + offset, 700, t.damage, 1, t.token.element, t.token.colorHex, false);
      }
      this.playVfx?.('collect_burst', t.x, t.y, { tint: t.token.colorHex, scale: 0.45 });
    }
  }

  checkMirrorCrossing(x: number, y: number, radius: number): MirrorField | null {
    for (const m of this.mirrors) {
      if (!m.active) continue;
      const px = -m.ny; const py = m.nx;
      const x1 = m.x - px * m.halfWidth; const y1 = m.y - py * m.halfWidth;
      const x2 = m.x + px * m.halfWidth; const y2 = m.y + py * m.halfWidth;
      const r = radius + 6;
      if (distPointToSegmentSq(x, y, x1, y1, x2, y2) <= r * r) return m;
    }
    return null;
  }

  checkVortexHit(x: number, y: number, radius: number, enemies: EnemyManager, hitEnemy: HitEnemyFn, spawnRing: RingVfxFn, spawnBolt: SpawnDerivedBoltFn): boolean {
    for (const v of this.vortices) {
      if (!v.active) continue;
      const r = radius + 34;
      if (distanceSq(x, y, v.x, v.y) <= r * r) {
        this.detonateVortex(v, enemies, hitEnemy, spawnRing, spawnBolt);
        return true;
      }
    }
    return false;
  }

  update(
    dtMs: number,
    dt: number,
    px: number,
    py: number,
    enemies: EnemyManager,
    hitEnemy: HitEnemyFn,
    spawnRing: RingVfxFn,
    spawnBolt: SpawnDerivedBoltFn,
    callbacks: AttackCallbacks,
  ): void {
    this.tetherGfx.clear();
    this.stepMirrors(dtMs, dt, enemies, spawnBolt, callbacks);
    this.stepVortices(dtMs, dt, enemies, hitEnemy, spawnRing, spawnBolt, callbacks);
    this.stepTurrets(dtMs, enemies, spawnBolt, callbacks);
    this.stepOrbitPlates(dt, px, py, enemies, hitEnemy, spawnRing, spawnBolt, callbacks);
  }

  clearAll(): void {
    this.tetherGfx.clear();
    for (const m of this.mirrors) { m.active = false; m.bar.setVisible(false); }
    for (const v of this.vortices) { v.active = false; v.core.setVisible(false); v.aura.setVisible(false); }
    for (const t of this.turrets) { t.active = false; t.body.setVisible(false); }
    for (const p of this.plates) { p.active = false; p.body.setVisible(false); }
  }

  private stepMirrors(dtMs: number, dt: number, enemies: EnemyManager, spawnBolt: SpawnDerivedBoltFn, callbacks: AttackCallbacks): void {
    for (const m of this.mirrors) {
      if (!m.active) continue;
      m.lifeMs -= dtMs; m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.lifeMs <= 0 || isOutsideArena(m.x, m.y, ARENA)) { m.active = false; m.bar.setVisible(false); continue; }
      m.bar.setPosition(m.x, m.y);
      if (m.token.tier >= 4 && enemies.consumeFirstBulletInRadius(m.x, m.y, m.halfWidth * 0.7)) {
        m.absorbCount += 1;
        callbacks.onBulletCleared(m.x, m.y, 1);
        if (m.absorbCount >= SKILL_MECHANIC_PARAMS.S08.tier4AbsorbPerCounterArrow) {
          m.absorbCount = 0;
          const t = findNearest(m.x, m.y, enemies.active, 620);
          if (t) {
            const ang = Math.atan2(t.y - m.y, t.x - m.x);
            spawnBolt(m.x, m.y, ang, 720, Math.round(m.token.spiritPower * SKILL_MECHANIC_PARAMS.S08.tier4CounterArrowDmgRatio), 1, m.token.element, m.token.colorHex, false);
          }
        }
      }
    }
  }

  private stepVortices(dtMs: number, dt: number, enemies: EnemyManager, hitEnemy: HitEnemyFn, spawnRing: RingVfxFn, spawnBolt: SpawnDerivedBoltFn, callbacks: AttackCallbacks): void {
    for (const v of this.vortices) {
      if (!v.active) continue;
      v.lifeMs -= dtMs; v.x += v.vx * dt; v.y += v.vy * dt;
      if (isOutsideArena(v.x, v.y, ARENA, -34)) {
        if (v.token.tier >= 4) {
          const speed = SKILL_MECHANIC_PARAMS.S10.tier4WallSlideSpeedPx;
          if (v.x <= ARENA.left + 36) { v.x = ARENA.left + 36; v.vx = 0; v.vy = -speed; }
          else if (v.x >= ARENA.right - 36) { v.x = ARENA.right - 36; v.vx = 0; v.vy = speed; }
          if (v.y <= ARENA.top + 36) { v.y = ARENA.top + 36; v.vx = speed; v.vy = 0; }
          else if (v.y >= ARENA.bottom - 36) { v.y = ARENA.bottom - 36; v.vx = -speed; v.vy = 0; }
        } else { v.lifeMs = 0; }
      }
      if (v.lifeMs <= 0) {
        if (v.token.tier >= 3 && v.swallowedCount > 0) this.detonateVortex(v, enemies, hitEnemy, spawnRing, spawnBolt);
        else { v.active = false; v.core.setVisible(false); v.aura.setVisible(false); }
        continue;
      }
      v.core.setPosition(v.x, v.y); v.aura.setPosition(v.x, v.y);
      if (v.swallowedCount < v.absorbCap && enemies.consumeFirstBulletInRadius(v.x, v.y, 34)) {
        v.swallowedCount += 1;
        callbacks.onBulletCleared(v.x, v.y, 1);
      }
      for (const e of enemies.queryCircle(v.x, v.y, v.pullRadius)) {
        if (!e.active || e.def.isBoss) continue;
        const dx = v.x - e.x; const dy = v.y - e.y; const d = Math.hypot(dx, dy) || 1;
        e.x += (dx / d) * 62 * dt; e.y += (dy / d) * 62 * dt;
      }
    }
  }

  private detonateVortex(v: VortexField, enemies: EnemyManager, hitEnemy: HitEnemyFn, spawnRing: RingVfxFn, spawnBolt: SpawnDerivedBoltFn): void {
    v.active = false; v.core.setVisible(false); v.aura.setVisible(false);
    const p10 = SKILL_MECHANIC_PARAMS.S10;
    spawnRing(v.x, v.y, p10.detonateRadiusPx, v.token.colorHex, 0.3, 0xffffff, 260);
    this.playVfx?.('mana_burst', v.x, v.y, { tint: v.token.colorHex, scale: 0.9 });
    for (const e of enemies.queryCircle(v.x, v.y, p10.detonateRadiusPx)) hitEnemy(e, v.damage, v.x, v.y, 180, v.token, false);
    const shards = Math.max(0, v.swallowedCount);
    const shardDmg = Math.round(v.token.spiritPower * p10.shardDmgRatio);
    for (let i = 0; i < shards; i++) {
      const ang = (Math.PI * 2 * i) / shards;
      spawnBolt(v.x, v.y, ang, 640, shardDmg, p10.shardPierce, v.token.element, v.token.colorHex, false);
    }
  }

  private stepTurrets(dtMs: number, enemies: EnemyManager, spawnBolt: SpawnDerivedBoltFn, callbacks: AttackCallbacks): void {
    for (const t of this.turrets) {
      if (!t.active) continue;
      t.lifeMs -= dtMs;
      t.body.rotation += 0.04;
      if (t.lifeMs <= 0) {
        t.active = false; t.body.setVisible(false);
        if (t.token.tier >= 4) {
          const cnt = SKILL_MECHANIC_PARAMS.S15.tier4ExpireBurstCount;
          for (let i = 0; i < cnt; i++) {
            spawnBolt(t.x, t.y, (Math.PI * 2 * i) / cnt, 660, t.damage, 1, t.token.element, t.token.colorHex, false);
          }
          const clr = enemies.clearBulletsInRadius(t.x, t.y, SKILL_MECHANIC_PARAMS.S15.tier4ExpireClearRadiusPx);
          if (clr > 0) callbacks.onBulletCleared(t.x, t.y, clr);
        }
      }
    }
    if (this.turrets[0].active && this.turrets[1].active && (this.turrets[0].token.tier >= 3 || this.turrets[1].token.tier >= 3)) {
      const a = this.turrets[0]; const b = this.turrets[1];
      if (distanceSq(a.x, a.y, b.x, b.y) <= SKILL_MECHANIC_PARAMS.S15.tier3TetherMaxDistPx ** 2) {
        this.tetherGfx.lineStyle(4, a.token.colorHex, 0.85).lineBetween(a.x, a.y, b.x, b.y);
        a.tetherTickMs += dtMs;
        if (a.tetherTickMs >= SKILL_MECHANIC_PARAMS.S15.tier3TetherTickMs) {
          a.tetherTickMs = 0;
          const dmg = Math.round(a.token.spiritPower * SKILL_MECHANIC_PARAMS.S15.tier3TetherDmgRatio);
          for (const e of enemies.active) {
            if (!e.active) continue;
            const r = e.radius + 6;
            if (distPointToSegmentSq(e.x, e.y, a.x, a.y, b.x, b.y) <= r * r) enemies.damage(e, dmg, a.x, a.y, 0, callbacks.onKill, false);
          }
        }
      }
    }
  }

  private stepOrbitPlates(dt: number, px: number, py: number, enemies: EnemyManager, hitEnemy: HitEnemyFn, spawnRing: RingVfxFn, spawnBolt: SpawnDerivedBoltFn, callbacks: AttackCallbacks): void {
    const p12 = SKILL_MECHANIC_PARAMS.S12;
    for (const p of this.plates) {
      if (!p.active) continue;
      p.angle += p12.orbitAngularSpeedRadPerSec * dt;
      const x = px + Math.cos(p.angle) * 52;
      const y = py + Math.sin(p.angle) * 52;
      p.body.setPosition(x, y).setRotation(p.angle);
      if (enemies.consumeFirstBulletInRadius(x, y, 16)) {
        p.active = false; p.body.setVisible(false);
        callbacks.onBulletCleared(x, y, 1);
        if (p.token.tier >= 3) {
          spawnRing(x, y, p12.tier3BreakShockRadiusPx, p.token.colorHex, 0.25, 0xffffff, 180);
          const sdmg = Math.round(p.token.spiritPower * p12.tier3BreakShockDmgRatio);
          for (const e of enemies.queryCircle(x, y, p12.tier3BreakShockRadiusPx)) enemies.damage(e, sdmg, x, y, 120, callbacks.onKill, false);
          const t = findNearest(x, y, enemies.active, 450);
          if (t) spawnBolt(x, y, Math.atan2(t.y - y, t.x - x), 680, Math.round(p.token.spiritPower * p12.tier3CounterDartDmgRatio), 0, p.token.element, p.token.colorHex, false);
        }
        continue;
      }
      for (const e of enemies.queryCircle(x, y, 14)) {
        hitEnemy(e, p.damage, px, py, 200, p.token, false);
        p.active = false; p.body.setVisible(false);
        break;
      }
    }
  }
}
