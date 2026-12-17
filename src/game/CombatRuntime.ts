// v3.0 主角单波运行时计数器（战斗时钟、治疗软上限、噬灵吸血节流器）、移速与瞄准、波末吸珠回收

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { LIMITS } from '../config/limits';
import { RULE_ITEM_PARAMS } from '../data/itemsData';
import { PLAYER_BASE } from '../data/shop';
import type { BossHudInfo, Element, SlotArtifact } from '../data/types';
import { V3_WAVES } from '../data/wavesData';
import { clampToArena } from '../systems/arena';
import {
  createBlastHealThrottler,
  getSlotSameElemCritBonus,
  resetBlastHealThrottler,
  resolveDeathSave,
  stepNascentAura,
  tryTriggerBlastHeal,
  type BlastHealThrottlerState,
  type BreakthroughModifiers,
} from '../systems/breakthrough';
import { calcOverflowBoltDamage, resolveIncomingDamage, resolveWaveHeal } from '../systems/combat';
import type { Rng } from '../systems/rng';
import {
  analyzePentagonEdges,
  stepFiveElementEngine,
  toFormationConfigs,
  type FiveElementEngineState,
} from '../systems/fiveElementEngine';
import {
  countOwnedItems,
  createLifestealThrottler,
  resetLifestealThrottler,
  type LifestealThrottlerState,
  type PlayerStats,
  type RuleModifiers,
} from '../systems/stats';
import { findNearest } from '../systems/targeting';
import { isWaveSurgeActive, remainingWaveMs, type WaveState } from '../systems/wave';
import { xpForLevel, type XpState } from '../systems/xp';
import type { UiScene } from '../scenes/UiScene';
import type { AttackManager } from './AttackManager';
import type { AttackCallbacks } from './AttackTypes';
import type { AudioFx } from './AudioFx';
import type { EnemyManager } from './EnemyManager';
import type { JuiceSystem } from './JuiceSystem';
import type { OrbManager } from './OrbManager';
import type { PlayerView } from './PlayerView';

export interface WaveCombatCounters {
  combatElapsedMs: number;
  waveHealAccum: number;
  deathSaveUsedThisWave: boolean;
  nascentAuraTimerMs: number;
  readonly lifesteal: LifestealThrottlerState;
  readonly blastHeal: BlastHealThrottlerState;
}

export function createWaveCounters(): WaveCombatCounters {
  return {
    combatElapsedMs: 0,
    waveHealAccum: 0,
    deathSaveUsedThisWave: false,
    nascentAuraTimerMs: 0,
    lifesteal: createLifestealThrottler(),
    blastHeal: createBlastHealThrottler(),
  };
}

export function resetWaveCounters(c: WaveCombatCounters): void {
  c.combatElapsedMs = 0;
  c.waveHealAccum = 0;
  c.deathSaveUsedThisWave = false;
  c.nascentAuraTimerMs = 0;
  resetLifestealThrottler(c.lifesteal);
  resetBlastHealThrottler(c.blastHeal);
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

export function syncPlayerAndHud(params: {
  playerView: PlayerView;
  ui: UiScene | null;
  x: number;
  y: number;
  invulnMs: number;
  shield: number;
  slots: readonly (SlotArtifact | null)[];
  slotElements: readonly Element[];
  engine: FiveElementEngineState;
  waveIndex: number;
  waveState: WaveState;
  hp: number;
  maxHp: number;
  xpState: XpState;
  orbs: number;
  ownedXinfa: Readonly<Record<string, number>>;
  maxPressure: number;
  boss: BossHudInfo | null;
  dt: number;
  moveX: number;
  moveY: number;
}): void {
  const formation = toFormationConfigs(params.slots, params.slotElements);
  const edges = analyzePentagonEdges(formation);
  const totalPressure = params.engine.slots.reduce((sum, s) => sum + s.pressure, 0);
  params.playerView.sync(params.x, params.y, totalPressure, params.invulnMs, params.shield, formation, params.engine, edges, params.dt, params.moveX, params.moveY);
  const waveDef = V3_WAVES[params.waveIndex];
  params.ui?.hud.update({
    wave: params.waveIndex + 1, totalWaves: V3_WAVES.length, realmName: waveDef.realmName,
    remainingWaveMs: remainingWaveMs(params.waveState), isBossWave: Boolean(waveDef.isBossWave),
    hp: params.hp, maxHp: params.maxHp, shield: params.shield,
    level: params.xpState.level, xp: params.xpState.xp,
    xpRequired: xpForLevel(params.xpState.level), waveLevelUps: params.xpState.waveLevelUps,
    orbs: params.orbs, xinfaCount: countOwnedItems(params.ownedXinfa), maxPressure: params.maxPressure,
    slots: params.slots, slotRuntimes: params.engine.slots, edges, boss: params.boss,
    isSurge: isWaveSurgeActive(params.waveState, waveDef), dtMs: params.dt * 1000,
  });
}

export function spawnEnemyOrbDrop(
  orbManager: OrbManager,
  x: number,
  y: number,
  orbVal: number,
  waveOrbMul: number,
  statsOrbMul: number,
  rng: Rng,
): void {
  const rawOrb = orbVal * waveOrbMul * statsOrbMul;
  const dropVal = Math.floor(rawOrb) + (rng() < (rawOrb % 1) ? 1 : 0);
  if (dropVal > 0) orbManager.spawn(x, y, dropVal);
}

export function applyCombatIncomingDamage(params: {
  hp: number;
  shield: number;
  invulnMs: number;
  bulletDamage: number;
  contactDamage: number;
  armor: number;
  playerView: PlayerView;
  juice: JuiceSystem;
  audio: AudioFx;
  px?: number;
  py?: number;
}): { hp: number; shield: number; invulnMs: number; dead: boolean } {
  const incoming = params.bulletDamage + (params.invulnMs <= 0 ? params.contactDamage : 0);
  if (incoming <= 0) return { hp: params.hp, shield: params.shield, invulnMs: params.invulnMs, dead: false };
  const res = resolveIncomingDamage(params.hp, params.shield, incoming, params.armor);
  const nextInvuln = params.contactDamage > 0 && params.invulnMs <= 0 ? PLAYER_BASE.contactInvulnMs : params.invulnMs;
  if (res.hpLost > 0) {
    params.playerView.pulseHurt();
    params.juice.onPlayerHurt(params.px, params.py, res.hpLost);
  }
  params.audio.play('hurt');
  return { hp: res.hp, shield: res.shield, invulnMs: nextInvuln, dead: res.hp <= 0 };
}

export function applyNascentAuraTick(
  counters: WaveCombatCounters,
  dtMs: number,
  btMods: BreakthroughModifiers,
  enemies: EnemyManager,
  juice: JuiceSystem,
  px: number,
  py: number,
): void {
  const aura = stepNascentAura(counters.nascentAuraTimerMs, dtMs, btMods.nascentAuraEnabled);
  counters.nascentAuraTimerMs = aura.nextTimerMs;
  if (aura.triggered) {
    enemies.applyGlobalSlow(aura.slowFactor, aura.durationMs);
    juice.onNascentAura(px, py);
  }
}

export function applyBlastHealTick(
  counters: WaveCombatCounters,
  btMods: BreakthroughModifiers,
  hp: number,
  maxHp: number,
): number {
  if (btMods.annihilationHealAmount <= 0) return hp;
  return tryTriggerBlastHeal(
    counters.blastHeal,
    counters.combatElapsedMs,
    btMods.annihilationHealAmount,
    btMods.annihilationHealCapPerSec,
    hp,
    maxHp,
  ).nextHp;
}

export function tryCombatDeathSave(
  hp: number,
  maxHp: number,
  btMods: BreakthroughModifiers,
  counters: WaveCombatCounters,
  enemies: EnemyManager,
  juice: JuiceSystem,
  audio: AudioFx,
  px: number,
  py: number,
): { saved: boolean; nextHp: number; invulnMs: number } {
  const res = resolveDeathSave(hp, maxHp, btMods.deathSavePerWave, counters.deathSaveUsedThisWave);
  if (!res.triggered) return { saved: false, nextHp: hp, invulnMs: 0 };
  counters.deathSaveUsedThisWave = true;
  if (res.clearBullets) enemies.clearAllBullets();
  juice.onDeathSave(px, py);
  audio.play('waveClear');
  return { saved: true, nextHp: res.nextHp, invulnMs: res.invulnMs };
}

export function stepFormationCombat(params: {
  engine: FiveElementEngineState;
  slots: readonly (SlotArtifact | null)[];
  slotElements: readonly Element[];
  dtMs: number;
  stats: PlayerStats;
  rules: RuleModifiers;
  btMods: BreakthroughModifiers;
  playerX: number;
  playerY: number;
  cursorAngle: number;
  enemies: EnemyManager;
  attacks: AttackManager;
  playerView: PlayerView;
  audio: AudioFx;
  attackCb: AttackCallbacks;
}): void {
  const formation = toFormationConfigs(params.slots, params.slotElements);
  const res = stepFiveElementEngine(params.engine, formation, params.dtMs, {
    globalAtkSpeedBonus: params.stats.atkSpeedPct,
    maxPressure: params.btMods.maxPressure,
    slot0CdMul: params.btMods.slot0CdMul,
    canFire: () => params.enemies.active.length > 0,
    onPressureOverflow: (_slotIdx, element) => {
      if (params.rules.overflowBoltOn) {
        fireR01OverflowBolt(params.attacks, params.enemies, params.playerX, params.playerY, params.cursorAngle, params.stats.spirit, params.stats.critRate, element);
      }
    },
  });
  for (const pulse of res.pulses) params.playerView.flashEdgePulse(pulse.from, pulse.to, pulse.kind);
  for (const cast of res.casts) {
    params.playerView.pulseCast(cast.slotIndex);
    params.audio.playCast(cast.pressure);
    const critRate = Math.min(1, params.stats.critRate + getSlotSameElemCritBonus(cast.slotIndex, res.edges, params.btMods.sameEdgeCritBonus));
    params.attacks.executeCast(
      cast, params.playerX, params.playerY, params.cursorAngle, params.stats.strength, params.stats.spirit, params.stats.maxHp,
      1, critRate, params.enemies, params.attackCb, params.btMods.rangedBonusPierce, params.btMods.meleeSwordWave,
    );
  }
  params.attacks.update(params.dtMs, params.enemies, params.attackCb);
}
