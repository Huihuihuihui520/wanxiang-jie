// 第 20 波双阶段终极 Boss 控制器（P1 弹幕圆环+红光冲锋；P2 <50% 血量激光扫射+召唤瘴妖）

import { ARENA } from '../config/arena';
import { clampToArena } from '../systems/arena';
import { BOSS_PARAMS, stepBossBrain } from '../systems/bossLogic';
import type { EnemyAux } from './EnemyAux';
import type { EnemyInstance } from './EnemyManager';

export interface BossStepResult {
  readonly beamHitDamage: number;
  readonly phaseChangedTo2: boolean;
}

export function stepAscensionBoss(
  e: EnemyInstance,
  dtMs: number,
  dt: number,
  px: number,
  py: number,
  playerRadius: number,
  moveScale: number,
  aux: EnemyAux,
  enemyCount: number,
): BossStepResult {
  const def = e.def;
  const out = stepBossBrain({
    x: e.x,
    y: e.y,
    hp: e.hp,
    maxHp: e.maxHp,
    radius: e.radius,
    speed: def.speed,
    telegraphMs: def.telegraphMs ?? BOSS_PARAMS.telegraphMs,
    chargeDistance: def.chargeDistance ?? 440,
    chargeSpeed: def.chargeSpeed ?? 520,
    chargeWidth: def.chargeWidth ?? 68,
    aiState: e.aiState,
    aiTimerMs: e.aiTimerMs,
    chargeDirX: e.chargeDirX,
    chargeDirY: e.chargeDirY,
    chargeLeft: e.chargeLeft,
    boss: e.boss,
    dtMs,
    dt,
    px,
    py,
    playerRadius,
    moveScale,
    bounds: ARENA,
  });

  e.x = out.x;
  e.y = out.y;
  e.aiState = out.aiState;
  e.aiTimerMs = out.aiTimerMs;
  e.chargeDirX = out.chargeDirX;
  e.chargeDirY = out.chargeDirY;
  e.chargeLeft = out.chargeLeft;

  if (out.telegraphAction === 'start_beam') {
    e.telegraph = aux.acquireTelegraph(
      e.x,
      e.y,
      e.chargeDirX,
      e.chargeDirY,
      BOSS_PARAMS.beamLength,
      BOSS_PARAMS.beamWidth,
      e.radius,
    );
  } else if (out.telegraphAction === 'start_charge') {
    e.telegraph = aux.acquireTelegraph(
      e.x,
      e.y,
      e.chargeDirX,
      e.chargeDirY,
      def.chargeDistance ?? 440,
      def.chargeWidth ?? 68,
      e.radius,
    );
  } else if (out.telegraphAction === 'end') {
    aux.releaseTelegraph(e.telegraph);
    e.telegraph = null;
  }

  if (out.beamActive) {
    aux.drawBossBeam(e.x, e.y, out.beamAngle, BOSS_PARAMS.beamLength, BOSS_PARAMS.beamWidth);
  } else {
    aux.clearBossBeam();
  }

  for (const b of out.bullets) {
    aux.spawnBullet(b.x, b.y, b.dirX, b.dirY, b.speed, b.radius, b.damage);
  }
  for (let i = 0; i < out.summonShooterCount && enemyCount + i < 24; i++) {
    const ox = i % 2 === 0 ? -120 : 120;
    const oy = i < 2 ? 75 : -75;
    const pos = clampToArena(e.x + ox, e.y + oy, 16, ARENA);
    aux.queueSpawn('shooter', BOSS_PARAMS.summonHpMul, pos.x, pos.y);
  }

  return {
    beamHitDamage: out.beamHitDamage,
    phaseChangedTo2: out.phaseChangedTo2,
  };
}

export function stepCharger(
  e: EnemyInstance,
  dtMs: number,
  dt: number,
  px: number,
  py: number,
  moveScale: number,
  aux: EnemyAux,
): void {
  const def = e.def;
  if (e.aiState === 'chase') {
    e.aiTimerMs += dtMs;
    const dx = px - e.x; const dy = py - e.y; const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      const next = clampToArena(e.x + (dx / dist) * def.speed * moveScale * dt, e.y + (dy / dist) * def.speed * moveScale * dt, e.radius, ARENA);
      e.x = next.x; e.y = next.y;
    }
    if (e.aiTimerMs >= (def.chargeCooldownMs ?? 3200) && dist <= (def.chargeTriggerRange ?? 480) && dist > 1) {
      e.aiState = 'telegraph'; e.aiTimerMs = 0; e.chargeDirX = dx / dist; e.chargeDirY = dy / dist;
      e.telegraph = aux.acquireTelegraph(e.x, e.y, e.chargeDirX, e.chargeDirY, def.chargeDistance ?? 380, def.chargeWidth ?? 46, e.radius);
    }
    return;
  }
  if (e.aiState === 'telegraph') {
    e.aiTimerMs += dtMs;
    if (e.aiTimerMs >= (def.telegraphMs ?? 700)) {
      aux.releaseTelegraph(e.telegraph); e.telegraph = null; e.aiState = 'charge'; e.aiTimerMs = 0; e.chargeLeft = def.chargeDistance ?? 380;
    }
    return;
  }
  const step = Math.min(e.chargeLeft, (def.chargeSpeed ?? 540) * dt);
  const next = clampToArena(e.x + e.chargeDirX * step, e.y + e.chargeDirY * step, e.radius, ARENA);
  e.x = next.x; e.y = next.y; e.chargeLeft -= step;
  if (e.chargeLeft <= 0) { e.aiState = 'chase'; e.aiTimerMs = 0; }
}

export function stepTeleporter(
  e: EnemyInstance,
  dtMs: number,
  dt: number,
  px: number,
  py: number,
  moveScale: number,
  waveDmgMul: number,
  aux: EnemyAux,
): void {
  const def = e.def;
  if (e.aiState === 'telegraph') {
    e.aiTimerMs += dtMs;
    if (e.aiTimerMs >= (def.telegraphMs ?? 700)) {
      aux.releaseTelegraph(e.telegraph); e.telegraph = null; e.aiState = 'chase'; e.aiTimerMs = 0;
      e.x = e.teleportTargetX; e.y = e.teleportTargetY;
      const dx = px - e.x; const dy = py - e.y; const d = Math.hypot(dx, dy) || 1;
      aux.spawnBullet(e.x, e.y, dx / d, dy / d, def.bulletSpeed ?? 220, 7, Math.round((def.bulletDamage ?? 12) * waveDmgMul));
    }
    return;
  }
  const dx = px - e.x; const dy = py - e.y; const dist = Math.hypot(dx, dy) || 1;
  const next = clampToArena(e.x + (dx / dist) * def.speed * moveScale * dt, e.y + (dy / dist) * def.speed * moveScale * dt, e.radius, ARENA);
  e.x = next.x; e.y = next.y;
  e.aiTimerMs += dtMs;
  if (e.aiTimerMs >= (def.teleportCooldownMs ?? 3600)) {
    const ang = Math.atan2(e.y - py, e.x - px) + Math.PI * 0.65;
    const dst = clampToArena(px + Math.cos(ang) * (def.teleportRange ?? 170), py + Math.sin(ang) * (def.teleportRange ?? 170), e.radius, ARENA);
    e.teleportTargetX = dst.x; e.teleportTargetY = dst.y;
    e.aiState = 'telegraph'; e.aiTimerMs = 0;
    e.telegraph = aux.acquireCircleTelegraph(dst.x, dst.y, e.radius + 8);
  }
}
