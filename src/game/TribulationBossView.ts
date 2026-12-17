// W4/W9/W14 渡劫 Boss 运行时渲染与行为调度（雷纹法柱对象池、双煞狂暴、汇总 HUD）

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import type { BossHudInfo, EnemyKind } from '../data/types';
import { ENEMY_DEFS } from '../data/wavesData';
import {
  buildBossHudInfo,
  createThunderPillar,
  stepHornKing,
  stepThunderLord,
  stepThunderPillar,
  stepTwinYang,
  stepTwinYin,
  triggerTwinEnrage,
  type BossHudSource,
  type ThunderPillarState,
} from '../systems/tribulationBoss';
import type { EnemyAux } from './EnemyAux';
import type { EnemyInstance } from './EnemyManager';

interface ThunderPillarVisual {
  state: ThunderPillarState;
  readonly base: Phaser.GameObjects.Arc;
  readonly ring: Phaser.GameObjects.Arc;
  readonly barA: Phaser.GameObjects.Rectangle;
  readonly barB: Phaser.GameObjects.Rectangle;
}

export function isTribulationBossKind(kind: EnemyKind): boolean {
  return (
    kind === 'boss_horn_king' ||
    kind === 'boss_thunder_lord' ||
    kind === 'boss_twin_yang' ||
    kind === 'boss_twin_yin'
  );
}

export function getBossSpawnPosition(kind: EnemyKind): { x: number; y: number } {
  if (kind === 'boss_twin_yang') return { x: ARENA.centerX - 150, y: ARENA.top + 110 };
  if (kind === 'boss_twin_yin') return { x: ARENA.centerX + 150, y: ARENA.top + 110 };
  if (kind === 'boss_horn_king' || kind === 'boss_thunder_lord') return { x: ARENA.centerX, y: ARENA.top + 100 };
  return { x: ARENA.centerX, y: ARENA.top + 90 };
}

export class TribulationBossView {
  private readonly pillars: ThunderPillarVisual[] = [];

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < LIMITS.maxThunderPillars; i++) {
      const base = scene.add
        .circle(0, 0, 18, 0x312e81, 0.92)
        .setStrokeStyle(3, 0x38bdf8, 1)
        .setDepth(DEPTH.domainGround + 2)
        .setVisible(false);
      const ring = scene.add
        .circle(0, 0, 30, 0x6366f1, 0.16)
        .setStrokeStyle(1.5, 0x818cf8, 0.8)
        .setDepth(DEPTH.domainGround + 1)
        .setVisible(false);
      const barA = scene.add
        .rectangle(0, 0, 32, 4, 0xe0f2fe, 0.95)
        .setDepth(DEPTH.domainGround + 3)
        .setVisible(false);
      const barB = scene.add
        .rectangle(0, 0, 4, 32, 0xe0f2fe, 0.95)
        .setDepth(DEPTH.domainGround + 3)
        .setVisible(false);
      this.pillars.push({
        state: { active: false, x: 0, y: 0, remainingMs: 0, fireTimerMs: 0, angleRad: 0 },
        base,
        ring,
        barA,
        barB,
      });
    }
  }

  get activePillarCount(): number {
    let n = 0;
    for (const p of this.pillars) if (p.state.active) n++;
    return n;
  }

  spawnPillar(x: number, y: number): boolean {
    const slot = this.pillars.find((p) => !p.state.active);
    if (!slot) return false;
    slot.state = createThunderPillar(x, y, 0);
    slot.base.setPosition(x, y).setAlpha(1).setVisible(true);
    slot.ring.setPosition(x, y).setAlpha(1).setVisible(true);
    slot.barA.setPosition(x, y).setRotation(0).setAlpha(1).setVisible(true);
    slot.barB.setPosition(x, y).setRotation(0).setAlpha(1).setVisible(true);
    return true;
  }

  updatePillars(dtMs: number, aux: EnemyAux): void {
    for (const slot of this.pillars) {
      if (!slot.state.active) continue;
      const bullets = stepThunderPillar(slot.state, dtMs);
      for (const b of bullets) aux.spawnBullet(b.x, b.y, b.dirX, b.dirY, b.speed, b.radius, b.damage);
      if (!slot.state.active) {
        slot.base.setVisible(false);
        slot.ring.setVisible(false);
        slot.barA.setVisible(false);
        slot.barB.setVisible(false);
        continue;
      }
      const alpha = slot.state.remainingMs < 1000 ? Math.max(0.25, slot.state.remainingMs / 1000) : 1;
      slot.base.setAlpha(alpha);
      slot.ring.setAlpha(alpha);
      slot.barA.setRotation(slot.state.angleRad).setAlpha(alpha);
      slot.barB.setRotation(slot.state.angleRad).setAlpha(alpha);
    }
  }

  clearPillars(): void {
    for (const slot of this.pillars) {
      slot.state.active = false;
      slot.base.setVisible(false);
      slot.ring.setVisible(false);
      slot.barA.setVisible(false);
      slot.barB.setVisible(false);
    }
  }
}

export function stepTribulationBoss(
  e: EnemyInstance,
  dtMs: number,
  dt: number,
  px: number,
  py: number,
  playerRadius: number,
  moveScale: number,
  aux: EnemyAux,
  tribView: TribulationBossView,
  onSlamExplode?: (x: number, y: number, radius: number) => void,
): number {
  const input = {
    x: e.x, y: e.y, radius: e.radius, speed: e.def.speed, rt: e.trib,
    dtMs, dt, px, py, playerRadius, moveScale, bounds: ARENA,
  };
  let out;
  if (e.kind === 'boss_horn_king') out = stepHornKing(input);
  else if (e.kind === 'boss_thunder_lord') out = stepThunderLord(input, tribView.activePillarCount);
  else if (e.kind === 'boss_twin_yang') out = stepTwinYang(input);
  else out = stepTwinYin(input);

  e.x = out.x;
  e.y = out.y;

  if (out.telegraphAction === 'start_line') {
    e.telegraph = aux.acquireTelegraph(
      out.telegraphX, out.telegraphY, out.telegraphDirX, out.telegraphDirY,
      out.telegraphLength, out.telegraphWidth, e.radius,
    );
  } else if (out.telegraphAction === 'start_circle') {
    e.telegraph = aux.acquireCircleTelegraph(out.telegraphX, out.telegraphY, out.telegraphRadius);
  } else if (out.telegraphAction === 'end') {
    aux.releaseTelegraph(e.telegraph);
    e.telegraph = null;
  }

  for (const b of out.bullets) aux.spawnBullet(b.x, b.y, b.dirX, b.dirY, b.speed, b.radius, b.damage);
  if (out.spawnPillar) tribView.spawnPillar(out.spawnPillar.x, out.spawnPillar.y);
  if (out.slamExploded) onSlamExplode?.(out.slamExploded.x, out.slamExploded.y, out.slamExploded.radius);
  return out.directDamage;
}

export function collectBossHudInfo(activeList: readonly EnemyInstance[]): BossHudInfo | null {
  const sources: BossHudSource[] = [];
  for (const e of activeList) {
    if (!e.active || !e.def.isBoss) continue;
    sources.push({
      kind: e.kind,
      name: e.def.name,
      hp: e.hp,
      maxHp: e.maxHp,
      phase: e.boss.phase,
      stunned: e.trib.state === 'stunned',
      enraged: e.trib.enraged,
    });
  }
  return buildBossHudInfo(sources, ENEMY_DEFS.boss_twin_yang.hp + ENEMY_DEFS.boss_twin_yin.hp);
}

export function handleBossDeathEffects(
  dead: EnemyInstance,
  activeList: readonly EnemyInstance[],
  tribView: TribulationBossView,
): void {
  if (dead.kind === 'boss_thunder_lord') tribView.clearPillars();
  if (dead.kind === 'boss_twin_yang' || dead.kind === 'boss_twin_yin') {
    for (const other of activeList) {
      if (!other.active || other.id === dead.id) continue;
      if (other.kind === 'boss_twin_yang' || other.kind === 'boss_twin_yin') {
        triggerTwinEnrage(other.trib);
        other.boss.phase = 2;
        other.body.setStrokeStyle(4, 0xfbbf24, 1);
      }
    }
  }
}
