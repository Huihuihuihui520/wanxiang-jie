// W4/W9/W14 渡劫 Boss 公共参数、状态容器、雷纹法柱与双煞 HUD 聚合（不依赖 Phaser）

import { LIMITS } from '../config/limits';
import type { BossHudInfo, EnemyKind } from '../data/types';
import type { ArenaBounds } from './arena';
import type { BossBulletSeed } from './bossLogic';

export const TRIBULATION_PARAMS = {
  hornKing: {
    telegraphMs: 700, maxCharges: 3, chargeDistance: 460, chargeSpeed: 540, chargeWidth: 58,
    cooldownMs: 2400, wallStunMs: 1200, gravelCount: 8, gravelSpeed: 215, gravelRadius: 7, gravelDamage: 12,
  },
  thunderLord: {
    telegraphMs: 750, teleportCooldownMs: 3800, teleportRange: 210, teleportRingCount: 6,
    teleportBulletSpeed: 220, teleportBulletRadius: 7, teleportBulletDamage: 14,
    pillarCooldownMs: 3200, pillarInitialTimerMs: 1800, pillarDurationMs: 6000,
    pillarMaxCount: LIMITS.maxThunderPillars, pillarFireIntervalMs: 1200, pillarBulletCount: 4,
    pillarRotateStepRad: Math.PI / 6, pillarBulletSpeed: 195, pillarBulletRadius: 7,
    pillarBulletDamage: 12, pillarPlaceRadius: 210,
  },
  twinFiends: {
    telegraphMs: 750, enrageSpeedMul: 1.35, enrageCdMul: 0.7, enrageBonusBullets: 2,
    yangSkillCdMs: 3200, yangChargeDistance: 440, yangChargeSpeed: 540, yangChargeWidth: 62,
    yangSlamRadius: 110, yangSlamDamage: 22, yangBurstCount: 4,
    yangBulletSpeed: 220, yangBulletRadius: 7, yangBulletDamage: 14,
    yinFanCdMs: 2200, yinFanCount: 5, yinFanSpreadDeg: 64, yinBulletSpeed: 230,
    yinBulletRadius: 7, yinBulletDamage: 14, yinTeleportCdMs: 3800, yinTeleportRange: 260,
    yinPreferredMinDist: 190, yinPreferredMaxDist: 330,
  },
} as const;

export type TribAiState = 'chase' | 'telegraph' | 'charge' | 'stunned';

export interface TribulationBossRuntime {
  state: TribAiState;
  timerMs: number;
  chargeChainCount: number;
  chargeDirX: number;
  chargeDirY: number;
  chargeLeft: number;
  stunRemainingMs: number;
  pillarTimerMs: number;
  pillarIndex: number;
  targetX: number;
  targetY: number;
  enraged: boolean;
  yangNextSkill: 'charge' | 'slam';
  yinShootTimerMs: number;
}

export interface ThunderPillarState {
  active: boolean;
  x: number;
  y: number;
  remainingMs: number;
  fireTimerMs: number;
  angleRad: number;
}

export interface TribBossStepInput {
  x: number; y: number; radius: number; speed: number;
  rt: TribulationBossRuntime; dtMs: number; dt: number;
  px: number; py: number; playerRadius: number; moveScale: number; bounds: ArenaBounds;
}

export interface TribBossStepOutput {
  readonly x: number; readonly y: number;
  readonly telegraphAction: 'none' | 'start_line' | 'start_circle' | 'end';
  readonly telegraphX: number; readonly telegraphY: number;
  readonly telegraphDirX: number; readonly telegraphDirY: number;
  readonly telegraphLength: number; readonly telegraphWidth: number; readonly telegraphRadius: number;
  readonly bullets: readonly BossBulletSeed[];
  readonly spawnPillar: { readonly x: number; readonly y: number } | null;
  readonly directDamage: number;
  readonly wallStunTriggered: boolean;
  readonly slamExploded: { readonly x: number; readonly y: number; readonly radius: number } | null;
}

export interface BossHudSource {
  readonly kind: EnemyKind; readonly name: string;
  readonly hp: number; readonly maxHp: number;
  readonly phase: 1 | 2; readonly stunned?: boolean; readonly enraged?: boolean;
}

export function baseTribOutput(x: number, y: number): TribBossStepOutput {
  return {
    x, y, telegraphAction: 'none', telegraphX: x, telegraphY: y,
    telegraphDirX: 1, telegraphDirY: 0, telegraphLength: 0, telegraphWidth: 0, telegraphRadius: 0,
    bullets: [], spawnPillar: null, directDamage: 0, wallStunTriggered: false, slamExploded: null,
  };
}

export function buildRingBullets(
  x: number, y: number, count: number, baseAngle: number, speed: number, radius: number, damage: number,
): BossBulletSeed[] {
  const out: BossBulletSeed[] = [];
  for (let i = 0; i < count; i++) {
    const a = baseAngle + (Math.PI * 2 * i) / count;
    out.push({ x, y, dirX: Math.cos(a), dirY: Math.sin(a), speed, radius, damage });
  }
  return out;
}

export function createTribulationRuntime(): TribulationBossRuntime {
  return {
    state: 'chase', timerMs: 0, chargeChainCount: 0, chargeDirX: 0, chargeDirY: 1,
    chargeLeft: 0, stunRemainingMs: 0, pillarTimerMs: TRIBULATION_PARAMS.thunderLord.pillarInitialTimerMs,
    pillarIndex: 0, targetX: 0, targetY: 0, enraged: false, yangNextSkill: 'charge', yinShootTimerMs: 0,
  };
}

export function resetTribulationRuntime(rt: TribulationBossRuntime): void {
  rt.state = 'chase'; rt.timerMs = 0; rt.chargeChainCount = 0; rt.chargeDirX = 0; rt.chargeDirY = 1;
  rt.chargeLeft = 0; rt.stunRemainingMs = 0; rt.pillarTimerMs = TRIBULATION_PARAMS.thunderLord.pillarInitialTimerMs;
  rt.pillarIndex = 0; rt.targetX = 0; rt.targetY = 0; rt.enraged = false; rt.yangNextSkill = 'charge'; rt.yinShootTimerMs = 0;
}

export function triggerTwinEnrage(rt: TribulationBossRuntime): boolean {
  if (rt.enraged) return false;
  rt.enraged = true;
  return true;
}

export function createThunderPillar(x: number, y: number, initialAngle = 0): ThunderPillarState {
  const p = TRIBULATION_PARAMS.thunderLord;
  return { active: true, x, y, remainingMs: p.pillarDurationMs, fireTimerMs: 0, angleRad: initialAngle };
}

export function stepThunderPillar(p: ThunderPillarState, dtMs: number): BossBulletSeed[] {
  if (!p.active || dtMs <= 0) return [];
  p.remainingMs -= dtMs;
  if (p.remainingMs <= 0) { p.active = false; return []; }
  const cfg = TRIBULATION_PARAMS.thunderLord;
  p.fireTimerMs += dtMs;
  if (p.fireTimerMs < cfg.pillarFireIntervalMs) return [];
  p.fireTimerMs -= cfg.pillarFireIntervalMs;
  const bullets = buildRingBullets(
    p.x, p.y, cfg.pillarBulletCount, p.angleRad,
    cfg.pillarBulletSpeed, cfg.pillarBulletRadius, cfg.pillarBulletDamage,
  );
  p.angleRad += cfg.pillarRotateStepRad;
  return bullets;
}

export function buildBossHudInfo(activeBosses: readonly BossHudSource[], twinBaseMaxHp: number): BossHudInfo | null {
  if (activeBosses.length === 0) return null;
  const twins = activeBosses.filter((b) => b.kind === 'boss_twin_yang' || b.kind === 'boss_twin_yin');
  if (twins.length > 0) {
    const yang = twins.find((b) => b.kind === 'boss_twin_yang');
    const yin = twins.find((b) => b.kind === 'boss_twin_yin');
    const hp = (yang?.hp ?? 0) + (yin?.hp ?? 0);
    const enraged = twins.length === 1 || twins.some((t) => Boolean(t.enraged));
    const detail = yang && yin
      ? `阳 ${Math.max(0, Math.ceil(yang.hp))} · 阴 ${Math.max(0, Math.ceil(yin.hp))}`
      : yang ? '阳煞狂暴·独存' : '阴煞狂暴·独存';
    return { name: '阴阳双煞', hp, maxHp: twinBaseMaxHp, phase: enraged ? 2 : 1, detail, aliveCount: twins.length, totalCount: 2, enraged };
  }
  const b = activeBosses[0];
  let detail = b.phase === 2 ? '二阶段·狂暴' : '一阶段';
  if (b.kind === 'boss_horn_king') detail = b.stunned ? '晕眩破绽' : '筑基劫';
  else if (b.kind === 'boss_thunder_lord') detail = '金丹劫';
  else if (b.kind === 'boss_placeholder') detail = '占位';
  return { name: b.name, hp: b.hp, maxHp: b.maxHp, phase: b.phase, detail, aliveCount: 1, totalCount: 1 };
}
