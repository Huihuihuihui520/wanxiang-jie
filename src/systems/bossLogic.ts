// 第 20 波「飞升大劫」双阶段 Boss 纯逻辑状态机（P1 弹幕圆环+红光冲锋；P2 <50% 激光扫射+召唤瘴妖，杀招预警 >= 0.65s）

import { clampToArena, type ArenaBounds } from './arena';
import { distPointToSegmentSq } from './geometry';

export const BOSS_PARAMS = {
  phase2HpRatio: 0.5,
  telegraphMs: 750,
  p1RingCdMs: 2800,
  p2RingCdMs: 2200,
  p1RingBullets: 10,
  p2RingBullets: 14,
  p1BulletSpeed: 205,
  p2BulletSpeed: 235,
  p1BulletDamage: 13,
  p2BulletDamage: 16,
  bulletRadius: 8,
  p1SkillCdMs: 4000,
  p2SkillCdMs: 3200,
  beamLength: 900,
  beamWidth: 44,
  beamSweepArcRad: Math.PI / 3,
  beamSweepDurationMs: 1100,
  beamDamage: 24,
  beamHitIntervalMs: 450,
  summonCooldownMs: 8000,
  summonCount: 2,
  summonHpMul: 10,
} as const;

export type BossAiState = 'chase' | 'telegraph' | 'charge' | 'beam_sweep';
export type BossPendingAction = 'charge' | 'beam';

export interface BossRuntimeData {
  phase: 1 | 2;
  ringTimerMs: number;
  summonTimerMs: number;
  pendingAction: BossPendingAction;
  beamAngle: number;
  beamStartAngle: number;
  beamSweepDir: 1 | -1;
  beamElapsedMs: number;
  beamHitCdMs: number;
}

export interface BossBulletSeed {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly speed: number;
  readonly radius: number;
  readonly damage: number;
}

export interface BossStepInput {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  telegraphMs: number;
  chargeDistance: number;
  chargeSpeed: number;
  chargeWidth: number;
  aiState: BossAiState;
  aiTimerMs: number;
  chargeDirX: number;
  chargeDirY: number;
  chargeLeft: number;
  boss: BossRuntimeData;
  dtMs: number;
  dt: number;
  px: number;
  py: number;
  playerRadius: number;
  moveScale: number;
  bounds: ArenaBounds;
}

export interface BossStepOutput {
  readonly x: number;
  readonly y: number;
  readonly aiState: BossAiState;
  readonly aiTimerMs: number;
  readonly chargeDirX: number;
  readonly chargeDirY: number;
  readonly chargeLeft: number;
  readonly phaseChangedTo2: boolean;
  readonly telegraphAction: 'none' | 'start_charge' | 'start_beam' | 'end';
  readonly beamActive: boolean;
  readonly beamAngle: number;
  readonly beamHitDamage: number;
  readonly summonShooterCount: number;
  readonly bullets: readonly BossBulletSeed[];
}

export function createBossRuntime(): BossRuntimeData {
  return {
    phase: 1,
    ringTimerMs: 0,
    summonTimerMs: 0,
    pendingAction: 'charge',
    beamAngle: 0,
    beamStartAngle: 0,
    beamSweepDir: 1,
    beamElapsedMs: 0,
    beamHitCdMs: 0,
  };
}

export function resetBossRuntime(b: BossRuntimeData): void {
  b.phase = 1;
  b.ringTimerMs = 0;
  b.summonTimerMs = 0;
  b.pendingAction = 'charge';
  b.beamAngle = 0;
  b.beamStartAngle = 0;
  b.beamSweepDir = 1;
  b.beamElapsedMs = 0;
  b.beamHitCdMs = 0;
}

export function stepBossBrain(input: BossStepInput): BossStepOutput {
  const { boss, dtMs, dt, px, py, playerRadius, moveScale, bounds } = input;
  let { x, y, aiState, aiTimerMs, chargeDirX, chargeDirY, chargeLeft } = input;
  let phaseChangedTo2 = false;
  let telegraphAction: BossStepOutput['telegraphAction'] = 'none';
  let beamHitDamage = 0;
  let summonShooterCount = 0;
  const bullets: BossBulletSeed[] = [];

  if (boss.phase === 1 && input.hp < input.maxHp * BOSS_PARAMS.phase2HpRatio) {
    boss.phase = 2;
    phaseChangedTo2 = true;
    summonShooterCount += BOSS_PARAMS.summonCount;
    boss.summonTimerMs = 0;
    boss.pendingAction = 'beam';
  }

  const phase2 = boss.phase === 2;
  const warnMs = Math.max(650, input.telegraphMs || BOSS_PARAMS.telegraphMs);

  if (aiState === 'telegraph') {
    aiTimerMs += dtMs;
    if (aiTimerMs >= warnMs) {
      telegraphAction = 'end';
      aiTimerMs = 0;
      if (boss.pendingAction === 'beam') {
        aiState = 'beam_sweep';
        boss.beamElapsedMs = 0;
        boss.beamHitCdMs = 0;
        boss.beamAngle = boss.beamStartAngle;
      } else {
        aiState = 'charge';
        chargeLeft = input.chargeDistance;
      }
    }
    return {
      x, y, aiState, aiTimerMs, chargeDirX, chargeDirY, chargeLeft,
      phaseChangedTo2, telegraphAction, beamActive: false, beamAngle: boss.beamAngle,
      beamHitDamage: 0, summonShooterCount, bullets,
    };
  }

  if (aiState === 'beam_sweep') {
    boss.beamElapsedMs += dtMs;
    if (boss.beamHitCdMs > 0) boss.beamHitCdMs = Math.max(0, boss.beamHitCdMs - dtMs);
    const ratio = Math.min(1, boss.beamElapsedMs / BOSS_PARAMS.beamSweepDurationMs);
    boss.beamAngle = boss.beamStartAngle + boss.beamSweepDir * BOSS_PARAMS.beamSweepArcRad * ratio;

    const ex = x + Math.cos(boss.beamAngle) * BOSS_PARAMS.beamLength;
    const ey = y + Math.sin(boss.beamAngle) * BOSS_PARAMS.beamLength;
    const hitR = BOSS_PARAMS.beamWidth / 2 + playerRadius;
    if (boss.beamHitCdMs <= 0 && distPointToSegmentSq(px, py, x, y, ex, ey) <= hitR * hitR) {
      beamHitDamage = BOSS_PARAMS.beamDamage;
      boss.beamHitCdMs = BOSS_PARAMS.beamHitIntervalMs;
    }

    const done = boss.beamElapsedMs >= BOSS_PARAMS.beamSweepDurationMs;
    if (done) {
      aiState = 'chase';
      aiTimerMs = 0;
      boss.pendingAction = 'charge';
      boss.beamSweepDir = boss.beamSweepDir === 1 ? -1 : 1;
    }
    return {
      x, y, aiState, aiTimerMs, chargeDirX, chargeDirY, chargeLeft,
      phaseChangedTo2, telegraphAction, beamActive: !done, beamAngle: boss.beamAngle,
      beamHitDamage, summonShooterCount, bullets,
    };
  }

  if (aiState === 'charge') {
    const step = Math.min(chargeLeft, input.chargeSpeed * dt);
    const next = clampToArena(x + chargeDirX * step, y + chargeDirY * step, input.radius, bounds);
    x = next.x;
    y = next.y;
    chargeLeft -= step;
    if (chargeLeft <= 0) {
      aiState = 'chase';
      aiTimerMs = 0;
      boss.pendingAction = phase2 ? 'beam' : 'charge';
    }
    return {
      x, y, aiState, aiTimerMs, chargeDirX, chargeDirY, chargeLeft,
      phaseChangedTo2, telegraphAction, beamActive: false, beamAngle: boss.beamAngle,
      beamHitDamage: 0, summonShooterCount, bullets,
    };
  }

  const dx = px - x;
  const dy = py - y;
  const dist = Math.hypot(dx, dy) || 1;
  const moveSpeed = (phase2 ? input.speed * 1.18 : input.speed) * moveScale;
  const moved = clampToArena(x + (dx / dist) * moveSpeed * dt, y + (dy / dist) * moveSpeed * dt, input.radius, bounds);
  x = moved.x;
  y = moved.y;

  boss.ringTimerMs += dtMs;
  const ringCd = phase2 ? BOSS_PARAMS.p2RingCdMs : BOSS_PARAMS.p1RingCdMs;
  if (boss.ringTimerMs >= ringCd) {
    boss.ringTimerMs -= ringCd;
    const count = phase2 ? BOSS_PARAMS.p2RingBullets : BOSS_PARAMS.p1RingBullets;
    const baseAng = Math.atan2(dy, dx);
    const bSpeed = phase2 ? BOSS_PARAMS.p2BulletSpeed : BOSS_PARAMS.p1BulletSpeed;
    const bDamage = phase2 ? BOSS_PARAMS.p2BulletDamage : BOSS_PARAMS.p1BulletDamage;
    for (let i = 0; i < count; i++) {
      const a = baseAng + (Math.PI * 2 * i) / count;
      bullets.push({
        x, y, dirX: Math.cos(a), dirY: Math.sin(a),
        speed: bSpeed, radius: BOSS_PARAMS.bulletRadius, damage: bDamage,
      });
    }
  }

  if (phase2) {
    boss.summonTimerMs += dtMs;
    if (boss.summonTimerMs >= BOSS_PARAMS.summonCooldownMs) {
      boss.summonTimerMs -= BOSS_PARAMS.summonCooldownMs;
      summonShooterCount += BOSS_PARAMS.summonCount;
    }
  }

  aiTimerMs += dtMs;
  const skillCd = phase2 ? BOSS_PARAMS.p2SkillCdMs : BOSS_PARAMS.p1SkillCdMs;
  if (aiTimerMs >= skillCd) {
    aiState = 'telegraph';
    aiTimerMs = 0;
    const useBeam = phase2 && boss.pendingAction === 'beam';
    boss.pendingAction = useBeam ? 'beam' : 'charge';
    if (useBeam) {
      const aim = Math.atan2(dy, dx);
      boss.beamStartAngle = aim - boss.beamSweepDir * (BOSS_PARAMS.beamSweepArcRad / 2);
      chargeDirX = Math.cos(boss.beamStartAngle);
      chargeDirY = Math.sin(boss.beamStartAngle);
      telegraphAction = 'start_beam';
    } else {
      chargeDirX = dx / dist;
      chargeDirY = dy / dist;
      telegraphAction = 'start_charge';
    }
  }

  return {
    x, y, aiState, aiTimerMs, chargeDirX, chargeDirY, chargeLeft,
    phaseChangedTo2, telegraphAction, beamActive: false, beamAngle: boss.beamAngle,
    beamHitDamage: 0, summonShooterCount, bullets,
  };
}
