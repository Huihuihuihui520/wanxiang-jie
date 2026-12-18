// 第 20 波双阶段终极 Boss 控制器（P1 弹幕圆环+红光冲锋；P2 <=8500 HP 激光预警+召唤瘴妖）

import { ARENA } from '../config/arena';
import { clampToArena } from '../systems/arena';
import { distPointToSegmentSq } from '../systems/geometry';
import type { EnemyAux } from './EnemyAux';
import type { EnemyInstance } from './EnemyManager';

export interface BossStepResult {
  readonly beamHitDamage: number;
  readonly summonShooter: boolean;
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
): BossStepResult {
  const def = e.def;
  const phase2 = e.hp <= 8500;
  let beamHitDamage = 0;
  let summonShooter = false;

  if (e.aiState === 'telegraph') {
    e.aiTimerMs += dtMs;
    if (e.aiTimerMs >= (def.telegraphMs ?? 700)) {
      aux.releaseTelegraph(e.telegraph);
      e.telegraph = null;
      if (e.bossPendingAction === 'beam') {
        // 结算宽 52px、长 900px 的即时红莲劫光
        const bx1 = e.x + e.chargeDirX * 900;
        const by1 = e.y + e.chargeDirY * 900;
        const hitR = 26 + playerRadius;
        if (distPointToSegmentSq(px, py, e.x, e.y, bx1, by1) <= hitR * hitR) {
          beamHitDamage = 28;
        }
        e.aiState = 'chase';
        e.aiTimerMs = 0;
        e.bossPendingAction = 'charge';
      } else {
        e.aiState = 'charge';
        e.aiTimerMs = 0;
        e.chargeLeft = def.chargeDistance ?? 440;
      }
    }
    return { beamHitDamage, summonShooter };
  }

  if (e.aiState === 'charge') {
    const step = Math.min(e.chargeLeft, (def.chargeSpeed ?? 520) * dt);
    const next = clampToArena(e.x + e.chargeDirX * step, e.y + e.chargeDirY * step, e.radius, ARENA);
    e.x = next.x;
    e.y = next.y;
    e.chargeLeft -= step;
    if (e.chargeLeft <= 0) {
      e.aiState = 'chase';
      e.aiTimerMs = 0;
      e.bossPendingAction = phase2 ? 'beam' : 'charge';
    }
    return { beamHitDamage, summonShooter };
  }

  // chase 状态：朝主角缓慢逼近，周期性发弹幕环与蓄力杀招
  const dx = px - e.x;
  const dy = py - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = (phase2 ? def.speed * 1.2 : def.speed) * moveScale;
  const moved = clampToArena(e.x + (dx / dist) * speed * dt, e.y + (dy / dist) * speed * dt, e.radius, ARENA);
  e.x = moved.x;
  e.y = moved.y;

  e.bossRingTimerMs += dtMs;
  const ringCd = phase2 ? 2200 : 2800;
  if (e.bossRingTimerMs >= ringCd) {
    e.bossRingTimerMs = 0;
    const count = phase2 ? 14 : 10;
    const baseAng = Math.atan2(dy, dx);
    for (let i = 0; i < count; i++) {
      const a = baseAng + (Math.PI * 2 * i) / count;
      aux.spawnBullet(e.x, e.y, Math.cos(a), Math.sin(a), phase2 ? 235 : 205, 8, phase2 ? 16 : 13);
    }
    if (phase2) summonShooter = true;
  }

  e.aiTimerMs += dtMs;
  const skillCd = phase2 ? 3200 : (def.chargeCooldownMs ?? 4200);
  if (e.aiTimerMs >= skillCd) {
    e.aiState = 'telegraph';
    e.aiTimerMs = 0;
    e.chargeDirX = dx / dist;
    e.chargeDirY = dy / dist;
    const useBeam = phase2 && e.bossPendingAction === 'beam';
    e.bossPendingAction = useBeam ? 'beam' : 'charge';
    e.telegraph = aux.acquireTelegraph(
      e.x,
      e.y,
      e.chargeDirX,
      e.chargeDirY,
      useBeam ? 900 : (def.chargeDistance ?? 440),
      useBeam ? 52 : (def.chargeWidth ?? 68),
      e.radius,
    );
  }

  return { beamHitDamage, summonShooter };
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
