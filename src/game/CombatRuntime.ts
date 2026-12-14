// 主角单波运行时计数器（移速/站立/治疗软上限/P18溢疗箭/P19吸珠冲刺/P13清弹反刃/S12碎盾爆），保持 GameScene < 370 行

import { CYCLE_PARAMS } from '../data/elements';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import { SKILL_MECHANIC_PARAMS } from '../data/skillParams';
import { LIMITS } from '../config/limits';
import { resolveWaveHeal } from '../systems/combat';
import type { CycleState } from '../systems/cycle';
import type { PlayerStats } from '../systems/stats';
import type { XinfaModifiers } from '../systems/xinfa';
import type { AttackManager } from './AttackManager';
import type { EnemyKillCallback, EnemyManager } from './EnemyManager';

export interface WaveCombatCounters {
  movingMs: number;
  standingMs: number;
  speedBuffRatio: number;
  speedBuffMs: number;
  waveHealAccum: number;
  overflowHealAccum: number;
  p18ArrowsThisSec: number;
  p18SecTimerMs: number;
  orbPulseAccum: number;
  clearedBulletAccum: number;
  waveConvertedShield: number;
}

export function createWaveCounters(): WaveCombatCounters {
  return {
    movingMs: 0, standingMs: 0, speedBuffRatio: 0, speedBuffMs: 0,
    waveHealAccum: 0, overflowHealAccum: 0, p18ArrowsThisSec: 0, p18SecTimerMs: 0,
    orbPulseAccum: 0, clearedBulletAccum: 0, waveConvertedShield: 0,
  };
}

export function resetWaveCounters(c: WaveCombatCounters): void {
  c.movingMs = 0; c.standingMs = 0; c.speedBuffRatio = 0; c.speedBuffMs = 0;
  c.waveHealAccum = 0; c.overflowHealAccum = 0; c.p18ArrowsThisSec = 0; c.p18SecTimerMs = 0;
  c.orbPulseAccum = 0; c.clearedBulletAccum = 0; c.waveConvertedShield = 0;
}

export function processWaveHeal(
  hp: number,
  maxHp: number,
  amount: number,
  creditOverflow: boolean,
  px: number,
  py: number,
  cursorAngle: number,
  c: WaveCombatCounters,
  stats: PlayerStats,
  mods: XinfaModifiers,
  attacks: AttackManager,
  enemies: EnemyManager,
): number {
  const res = resolveWaveHeal(hp, maxHp, amount, c.waveHealAccum, LIMITS.waveHealSoftCapRatio);
  c.waveHealAccum = res.nextWaveHealAccum;
  if (creditOverflow && res.overflowCredit > 0 && mods.overflowHealArrowsOn) {
    c.overflowHealAccum += res.overflowCredit;
    while (c.overflowHealAccum >= PASSIVE_MECHANIC_PARAMS.P18.overflowHealThreshold && c.p18ArrowsThisSec < PASSIVE_MECHANIC_PARAMS.P18.maxArrowsPerSec) {
      c.overflowHealAccum -= PASSIVE_MECHANIC_PARAMS.P18.overflowHealThreshold;
      const shot = Math.min(PASSIVE_MECHANIC_PARAMS.P18.arrowsPerTrigger, PASSIVE_MECHANIC_PARAMS.P18.maxArrowsPerSec - c.p18ArrowsThisSec);
      c.p18ArrowsThisSec += shot;
      attacks.fireOverflowArrows(px, py, cursorAngle, stats.spiritPower, 'wood', shot, mods, enemies);
    }
  }
  return res.hp;
}

export function processOrbPickups(
  gained: number,
  p29Stacks: number,
  px: number,
  py: number,
  cursorAngle: number,
  c: WaveCombatCounters,
  cycle: CycleState,
  stats: PlayerStats,
  mods: XinfaModifiers,
  attacks: AttackManager,
  enemies: EnemyManager,
): void {
  if (p29Stacks > 0) {
    c.speedBuffRatio = Math.max(c.speedBuffRatio, p29Stacks * PASSIVE_MECHANIC_PARAMS.P29.onOrbSpeedBonusPerStack);
    c.speedBuffMs = Math.max(c.speedBuffMs, PASSIVE_MECHANIC_PARAMS.P29.onOrbSpeedDurationMs);
  }
  if (!mods.orbPulseOn) return;
  c.orbPulseAccum += gained;
  while (c.orbPulseAccum >= PASSIVE_MECHANIC_PARAMS.P19.orbsPerTrigger) {
    c.orbPulseAccum -= PASSIVE_MECHANIC_PARAMS.P19.orbsPerTrigger;
    cycle.elapsedMs += CYCLE_PARAMS.baseIntervalMs * PASSIVE_MECHANIC_PARAMS.P19.pointerAdvanceRatio;
    const near = enemies.findPriorityTarget(px, py, 540, 'lowest_hp');
    const ang = near ? Math.atan2(near.y - py, near.x - px) : cursorAngle;
    attacks.fireDerivedBolt(px, py, ang, PASSIVE_MECHANIC_PARAMS.P19.bonusBoltSpeedPx, Math.round(stats.spiritPower * PASSIVE_MECHANIC_PARAMS.P19.bonusBoltDmgRatio), 0, 'wood', 0x4ce07a, mods, true);
  }
}

export function processClearedBullets(
  count: number,
  px: number,
  py: number,
  c: WaveCombatCounters,
  stats: PlayerStats,
  mods: XinfaModifiers,
  attacks: AttackManager,
  enemies: EnemyManager,
): void {
  if (!mods.clear3ReflectOn) return;
  c.clearedBulletAccum += count;
  while (c.clearedBulletAccum >= PASSIVE_MECHANIC_PARAMS.P13.clearsPerBlade) {
    c.clearedBulletAccum -= PASSIVE_MECHANIC_PARAMS.P13.clearsPerBlade;
    attacks.fireClearReflectBlades(px, py, stats.spiritPower, mods, enemies, 1);
  }
}

export function triggerS12BreakShock(
  px: number,
  py: number,
  spiritPower: number,
  enemies: EnemyManager,
  attacks: AttackManager,
  onKill: EnemyKillCallback,
): void {
  attacks.pixelVfx.playArea('fx_bagua_pulse', px, py, SKILL_MECHANIC_PARAMS.S12.tier3BreakShockRadiusPx, { tint: 0xc88f52 });
  for (const e of enemies.queryCircle(px, py, SKILL_MECHANIC_PARAMS.S12.tier3BreakShockRadiusPx)) {
    enemies.damage(e, Math.round(spiritPower * SKILL_MECHANIC_PARAMS.S12.tier3BreakShockDmgRatio), px, py, 180, onKill, false);
  }
}
