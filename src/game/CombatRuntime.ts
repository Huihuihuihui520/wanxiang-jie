// v3.0 主角单波运行时计数器（战斗时钟、治疗软上限、噬灵吸血节流器）、移速与瞄准、波末吸珠回收

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { LIMITS } from '../config/limits';
import { RULE_ITEM_PARAMS } from '../data/itemsData';
import { PLAYER_BASE } from '../data/shop';
import type { Element } from '../data/types';
import { clampToArena } from '../systems/arena';
import { calcOverflowBoltDamage, resolveWaveHeal } from '../systems/combat';
import { createLifestealThrottler, resetLifestealThrottler, type LifestealThrottlerState } from '../systems/stats';
import { findNearest } from '../systems/targeting';
import type { AttackManager } from './AttackManager';
import type { EnemyManager } from './EnemyManager';
import type { OrbManager } from './OrbManager';

export interface WaveCombatCounters {
  combatElapsedMs: number;
  waveHealAccum: number;
  readonly lifesteal: LifestealThrottlerState;
}

export function createWaveCounters(): WaveCombatCounters {
  return {
    combatElapsedMs: 0,
    waveHealAccum: 0,
    lifesteal: createLifestealThrottler(),
  };
}

export function resetWaveCounters(c: WaveCombatCounters): void {
  c.combatElapsedMs = 0;
  c.waveHealAccum = 0;
  resetLifestealThrottler(c.lifesteal);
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

export function stepPlayerMoveAndAim(
  px: number,
  py: number,
  currentAngle: number,
  moveX: number,
  moveY: number,
  moveSpeed: number,
  dt: number,
  joystickActive: boolean,
  pointer: Phaser.Input.Pointer | undefined,
  camera: Phaser.Cameras.Scene2D.Camera,
): { x: number; y: number; angle: number } {
  const isMoving = Math.abs(moveX) > 0.05 || Math.abs(moveY) > 0.05;
  let nextX = px;
  let nextY = py;
  if (moveX !== 0 || moveY !== 0) {
    const next = clampToArena(px + moveX * moveSpeed * dt, py + moveY * moveSpeed * dt, PLAYER_BASE.radius, ARENA);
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

export function computeSyncedHp(hp: number, prevMaxHp: number, nextMaxHp: number): number {
  if (nextMaxHp > prevMaxHp) return Math.min(nextMaxHp, hp + (nextMaxHp - prevMaxHp));
  return Math.max(1, Math.min(nextMaxHp, hp));
}

export function fireR01OverflowBolt(
  attacks: AttackManager,
  enemies: EnemyManager,
  px: number,
  py: number,
  cursorAngle: number,
  spirit: number,
  critRate: number,
  element: Element,
): void {
  const target = findNearest(px, py, enemies.active, 2000);
  const ang = target ? Math.atan2(target.y - py, target.x - px) : cursorAngle;
  attacks.fireDerivedBolt(px, py, ang, RULE_ITEM_PARAMS.R01.boltSpeedPx, calcOverflowBoltDamage(spirit), element, true, critRate);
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
