// 主角单波运行时计数器、移速与瞄准计算、波末吸珠回收（保持 GameScene < 370 行）

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { LIMITS } from '../config/limits';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import { PLAYER_BASE } from '../data/shop';
import { clampToArena } from '../systems/arena';
import { resolveWaveHeal } from '../systems/combat';
import type { OrbManager } from './OrbManager';

export interface WaveCombatCounters {
  movingMs: number;
  standingMs: number;
  speedBuffRatio: number;
  speedBuffMs: number;
  waveHealAccum: number;
  waveConvertedShield: number;
}

export function createWaveCounters(): WaveCombatCounters {
  return {
    movingMs: 0,
    standingMs: 0,
    speedBuffRatio: 0,
    speedBuffMs: 0,
    waveHealAccum: 0,
    waveConvertedShield: 0,
  };
}

export function resetWaveCounters(c: WaveCombatCounters): void {
  c.movingMs = 0;
  c.standingMs = 0;
  c.speedBuffRatio = 0;
  c.speedBuffMs = 0;
  c.waveHealAccum = 0;
  c.waveConvertedShield = 0;
}

export function processWaveHeal(
  hp: number,
  maxHp: number,
  amount: number,
  c: WaveCombatCounters,
): number {
  const res = resolveWaveHeal(hp, maxHp, amount, c.waveHealAccum, LIMITS.waveHealSoftCapRatio);
  c.waveHealAccum = res.nextWaveHealAccum;
  return res.hp;
}

export function processOrbPickups(p29Stacks: number, c: WaveCombatCounters): void {
  if (p29Stacks > 0) {
    c.speedBuffRatio = Math.max(
      c.speedBuffRatio,
      p29Stacks * PASSIVE_MECHANIC_PARAMS.P29.onOrbSpeedBonusPerStack,
    );
    c.speedBuffMs = Math.max(c.speedBuffMs, PASSIVE_MECHANIC_PARAMS.P29.onOrbSpeedDurationMs);
  }
}

export function stepPlayerMoveAndAim(
  px: number,
  py: number,
  currentAngle: number,
  moveX: number,
  moveY: number,
  baseMoveSpeed: number,
  dtMs: number,
  dt: number,
  joystickActive: boolean,
  pointer: Phaser.Input.Pointer | undefined,
  camera: Phaser.Cameras.Scene2D.Camera,
  counters: WaveCombatCounters,
): { x: number; y: number; angle: number } {
  const isMoving = Math.abs(moveX) > 0.05 || Math.abs(moveY) > 0.05;
  if (isMoving) {
    counters.movingMs += dtMs;
    counters.standingMs = 0;
  } else {
    counters.movingMs = 0;
    counters.standingMs += dtMs;
  }

  let nextX = px;
  let nextY = py;
  const speedTotal = baseMoveSpeed * (1 + counters.speedBuffRatio);
  if (moveX !== 0 || moveY !== 0) {
    const next = clampToArena(px + moveX * speedTotal * dt, py + moveY * speedTotal * dt, PLAYER_BASE.radius, ARENA);
    nextX = next.x;
    nextY = next.y;
  }

  let angle = currentAngle;
  if (joystickActive && isMoving) angle = Math.atan2(moveY, moveX);
  else if (pointer && (pointer.x !== 0 || pointer.y !== 0)) {
    const wp = camera.getWorldPoint(pointer.x, pointer.y);
    angle = Phaser.Math.Angle.Between(nextX, nextY, wp.x, wp.y);
  } else if (isMoving) {
    angle = Math.atan2(moveY, moveX);
  }

  return { x: nextX, y: nextY, angle };
}

export function stepWaveVacuumOrbs(
  orbManager: OrbManager,
  px: number,
  py: number,
  dt: number,
  dtMs: number,
  vacuumMs: number,
): { nextVacuumMs: number; gained: number; done: boolean } {
  const nextVacuumMs = vacuumMs - dtMs;
  let gained = orbManager.update(dt, px, py, 2000);
  const done = orbManager.activeCount === 0 || nextVacuumMs <= 0;
  if (done) gained += orbManager.collectAllOnWaveEnd();
  return { nextVacuumMs: done ? 0 : nextVacuumMs, gained, done };
}
