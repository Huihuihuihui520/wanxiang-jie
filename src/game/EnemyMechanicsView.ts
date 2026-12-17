// v3.1 新机制怪运行时表现与 AI 辅助（三矢妖巫扇形弹、赤炎自爆煞 700ms 红圈预警、玄盾石傀 180px 光环）

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { clampToArena } from '../systems/arena';
import {
  BOMBER_DEFAULTS,
  computeFanBulletDirs,
  createBomberHazard,
  shouldBomberTriggerProximity,
  stepBomberHazard,
  TRI_SHOOTER_DEFAULTS,
  WARDEN_AURA,
  type BomberHazardState,
} from '../systems/enemyMechanics';
import { stepAscensionBoss, stepCharger, stepTeleporter } from './BossController';
import type { EnemyAux, TelegraphHandle } from './EnemyAux';
import type { EnemyInstance } from './EnemyManager';
import { isTribulationBossKind, stepTribulationBoss, type TribulationBossView } from './TribulationBossView';

interface BomberHazardSlot {
  state: BomberHazardState;
  telegraph: TelegraphHandle | null;
  readonly fill: Phaser.GameObjects.Arc;
}

export class EnemyMechanicsView {
  private readonly hazards: BomberHazardSlot[] = [];
  private readonly auraGfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.auraGfx = scene.add.graphics().setDepth(DEPTH.domainGround + 1);
    for (let i = 0; i < LIMITS.maxBomberHazards; i++) {
      const fill = scene.add.circle(0, 0, 88, 0xff1e3c, 0.28).setDepth(DEPTH.telegraphs - 1).setVisible(false);
      this.hazards.push({
        state: { active: false, x: 0, y: 0, radius: 88, damage: 22, remainingMs: 0, durationMs: 700 },
        telegraph: null,
        fill,
      });
    }
  }

  armBomberHazard(
    x: number,
    y: number,
    radius: number,
    damage: number,
    telegraphMs: number,
    aux: EnemyAux,
  ): boolean {
    const slot = this.hazards.find((h) => !h.state.active);
    if (!slot) return false;
    slot.state = createBomberHazard(x, y, radius, damage, telegraphMs);
    slot.telegraph = aux.acquireCircleTelegraph(x, y, radius);
    slot.fill.setPosition(x, y).setRadius(radius).setScale(0.06).setVisible(true);
    return true;
  }

  updateBomberHazards(
    dtMs: number,
    px: number,
    py: number,
    playerRadius: number,
    waveDmgMul: number,
    aux: EnemyAux,
    onExplode?: (x: number, y: number, radius: number) => void,
  ): number {
    let totalDamage = 0;
    for (const slot of this.hazards) {
      if (!slot.state.active) continue;
      const tick = stepBomberHazard(slot.state, dtMs, px, py, playerRadius, waveDmgMul);
      if (tick.exploded) {
        aux.releaseTelegraph(slot.telegraph);
        slot.telegraph = null;
        slot.fill.setVisible(false);
        onExplode?.(slot.state.x, slot.state.y, slot.state.radius);
        totalDamage += tick.damage;
      } else {
        const prog = 1 - slot.state.remainingMs / slot.state.durationMs;
        slot.fill.setScale(Math.max(0.06, Math.min(1, prog)));
      }
    }
    return totalDamage;
  }

  renderWardenAuras(enemies: readonly EnemyInstance[]): void {
    this.auraGfx.clear();
    for (const e of enemies) {
      if (!e.active || e.kind !== 'warden') continue;
      const r = e.def.auraRadius ?? WARDEN_AURA.radius;
      this.auraGfx.fillStyle(0x38bdf8, 0.08).fillCircle(e.x, e.y, r);
      this.auraGfx.lineStyle(2, 0x38bdf8, 0.45).strokeCircle(e.x, e.y, r);
    }
  }

  clear(aux: EnemyAux): void {
    this.auraGfx.clear();
    for (const slot of this.hazards) {
      slot.state.active = false;
      aux.releaseTelegraph(slot.telegraph);
      slot.telegraph = null;
      slot.fill.setVisible(false);
    }
  }
}

export function stepTriShooter(
  e: EnemyInstance,
  dtMs: number,
  dt: number,
  px: number,
  py: number,
  moveScale: number,
  waveDmgMul: number,
  aux: EnemyAux,
): void {
  const dx = px - e.x;
  const dy = py - e.y;
  const dist = Math.hypot(dx, dy);
  e.aiTimerMs += dtMs;
  if (dist > TRI_SHOOTER_DEFAULTS.stopRange && dist > 1) {
    const next = clampToArena(
      e.x + (dx / dist) * e.def.speed * moveScale * dt,
      e.y + (dy / dist) * e.def.speed * moveScale * dt,
      e.radius,
      ARENA,
    );
    e.x = next.x;
    e.y = next.y;
  }
  const cd = e.def.shootCooldownMs ?? TRI_SHOOTER_DEFAULTS.cooldownMs;
  if (e.aiTimerMs >= cd && dist > 1) {
    e.aiTimerMs = 0;
    const dirs = computeFanBulletDirs(
      Math.atan2(dy, dx),
      e.def.fanCount ?? TRI_SHOOTER_DEFAULTS.fanCount,
      e.def.fanSpreadDeg ?? TRI_SHOOTER_DEFAULTS.fanSpreadDeg,
    );
    const spd = e.def.bulletSpeed ?? TRI_SHOOTER_DEFAULTS.bulletSpeed;
    const rad = e.def.bulletRadius ?? TRI_SHOOTER_DEFAULTS.bulletRadius;
    const dmg = Math.round((e.def.bulletDamage ?? TRI_SHOOTER_DEFAULTS.bulletDamage) * waveDmgMul);
    for (const d of dirs) aux.spawnBullet(e.x, e.y, d.dirX, d.dirY, spd, rad, dmg);
  }
}

export function stepBomber(
  e: EnemyInstance,
  dt: number,
  px: number,
  py: number,
  moveScale: number,
  aux: EnemyAux,
  mechanics: EnemyMechanicsView,
): boolean {
  const triggerRange = e.def.explodeTriggerRange ?? BOMBER_DEFAULTS.triggerRange;
  const trigger = (): boolean => {
    mechanics.armBomberHazard(
      e.x,
      e.y,
      e.def.explodeRadius ?? BOMBER_DEFAULTS.explodeRadius,
      e.def.explodeDamage ?? BOMBER_DEFAULTS.explodeDamage,
      e.def.telegraphMs ?? BOMBER_DEFAULTS.telegraphMs,
      aux,
    );
    return true;
  };
  if (shouldBomberTriggerProximity(e.x, e.y, px, py, triggerRange)) return trigger();
  const dx = px - e.x;
  const dy = py - e.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 1) {
    const next = clampToArena(
      e.x + (dx / dist) * e.def.speed * moveScale * dt,
      e.y + (dy / dist) * e.def.speed * moveScale * dt,
      e.radius,
      ARENA,
    );
    e.x = next.x;
    e.y = next.y;
  }
  return shouldBomberTriggerProximity(e.x, e.y, px, py, triggerRange) ? trigger() : false;
}

export interface EnemyBehaviorTick {
  readonly beamHitDamage: number;
  readonly bomberDetonated: boolean;
}

export function stepEnemyBehavior(
  e: EnemyInstance,
  dtMs: number,
  dt: number,
  px: number,
  py: number,
  playerRadius: number,
  moveScale: number,
  waveDmgMul: number,
  aux: EnemyAux,
  mechanics: EnemyMechanicsView,
  tribView: TribulationBossView,
  enemyCount: number,
  onBossPhase2?: (x: number, y: number) => void,
  onSlamExplode?: (x: number, y: number, radius: number) => void,
): EnemyBehaviorTick {
  if (isTribulationBossKind(e.kind)) {
    const directDmg = stepTribulationBoss(e, dtMs, dt, px, py, playerRadius, moveScale, aux, tribView, onSlamExplode);
    return { beamHitDamage: directDmg, bomberDetonated: false };
  }
  if (e.kind === 'boss_ascension') {
    const b = stepAscensionBoss(e, dtMs, dt, px, py, playerRadius, moveScale, aux, enemyCount);
    if (b.phaseChangedTo2) {
      e.body.setStrokeStyle(4, 0xfbbf24, 1);
      onBossPhase2?.(e.x, e.y);
    }
    return { beamHitDamage: b.beamHitDamage, bomberDetonated: false };
  }
  if (e.kind === 'charger_elite' || e.kind === 'boss_placeholder') {
    stepCharger(e, dtMs, dt, px, py, moveScale, aux);
    return { beamHitDamage: 0, bomberDetonated: false };
  }
  if (e.kind === 'teleporter_elite') {
    stepTeleporter(e, dtMs, dt, px, py, moveScale, waveDmgMul, aux);
    return { beamHitDamage: 0, bomberDetonated: false };
  }
  if (e.kind === 'tri_shooter') {
    stepTriShooter(e, dtMs, dt, px, py, moveScale, waveDmgMul, aux);
    return { beamHitDamage: 0, bomberDetonated: false };
  }
  if (e.kind === 'bomber') {
    const bomberDetonated = stepBomber(e, dt, px, py, moveScale, aux, mechanics);
    return { beamHitDamage: 0, bomberDetonated };
  }
  const dx = px - e.x;
  const dy = py - e.y;
  const dist = Math.hypot(dx, dy);
  if (e.kind === 'shooter') {
    e.aiTimerMs += dtMs;
    if (dist > 220 && dist > 1) {
      const n = clampToArena(e.x + (dx / dist) * e.def.speed * moveScale * dt, e.y + (dy / dist) * e.def.speed * moveScale * dt, e.radius, ARENA);
      e.x = n.x;
      e.y = n.y;
    }
    if (e.aiTimerMs >= (e.def.shootCooldownMs ?? 2200) && dist > 1) {
      e.aiTimerMs = 0;
      aux.spawnBullet(e.x, e.y, dx / dist, dy / dist, e.def.bulletSpeed ?? 200, e.def.bulletRadius ?? 7, Math.round((e.def.bulletDamage ?? 10) * waveDmgMul));
    }
    return { beamHitDamage: 0, bomberDetonated: false };
  }
  if (dist > 1) {
    const n = clampToArena(e.x + (dx / dist) * e.def.speed * moveScale * dt, e.y + (dy / dist) * e.def.speed * moveScale * dt, e.radius, ARENA);
    e.x = n.x;
    e.y = n.y;
  }
  return { beamHitDamage: 0, bomberDetonated: false };
}
