// W4/W9/W14 渡劫 Boss 纯逻辑状态机（不依赖 Phaser，杀招预警严格 >= 700ms）

import { clampToArena } from './arena';
import type { BossBulletSeed } from './bossLogic';
import { computeFanBulletDirs } from './enemyMechanics';
import {
  baseTribOutput,
  buildRingBullets,
  TRIBULATION_PARAMS,
  type TribBossStepInput,
  type TribBossStepOutput,
} from './tribulationCommon';
import { distanceSq } from './vec';

export {
  buildBossHudInfo,
  createThunderPillar,
  createTribulationRuntime,
  resetTribulationRuntime,
  stepThunderPillar,
  TRIBULATION_PARAMS,
  triggerTwinEnrage,
  type BossHudSource,
  type ThunderPillarState,
  type TribAiState,
  type TribBossStepInput,
  type TribBossStepOutput,
  type TribulationBossRuntime,
} from './tribulationCommon';

export function stepHornKing(input: TribBossStepInput): TribBossStepOutput {
  const cfg = TRIBULATION_PARAMS.hornKing;
  const { rt, dtMs, dt, px, py, moveScale, bounds, radius } = input;
  const dx = px - input.x;
  const dy = py - input.y;
  const dist = Math.hypot(dx, dy) || 1;

  if (rt.state === 'stunned') {
    rt.stunRemainingMs = Math.max(0, rt.stunRemainingMs - dtMs);
    if (rt.stunRemainingMs <= 0) { rt.state = 'chase'; rt.timerMs = 0; }
    return baseTribOutput(input.x, input.y);
  }
  if (rt.state === 'telegraph') {
    rt.timerMs += dtMs;
    if (rt.timerMs < cfg.telegraphMs) return baseTribOutput(input.x, input.y);
    rt.timerMs = 0;
    rt.state = 'charge';
    rt.chargeLeft = cfg.chargeDistance;
    return { ...baseTribOutput(input.x, input.y), telegraphAction: 'end' };
  }
  if (rt.state === 'charge') {
    const step = Math.min(rt.chargeLeft, cfg.chargeSpeed * dt);
    const rawX = input.x + rt.chargeDirX * step;
    const rawY = input.y + rt.chargeDirY * step;
    const next = clampToArena(rawX, rawY, radius, bounds);
    const hitWall = Math.abs(next.x - rawX) > 0.5 || Math.abs(next.y - rawY) > 0.5;
    rt.chargeLeft -= step;
    if (hitWall) {
      rt.state = 'stunned';
      rt.stunRemainingMs = cfg.wallStunMs;
      rt.chargeChainCount = 0;
      rt.chargeLeft = 0;
      rt.timerMs = 0;
      return { ...baseTribOutput(next.x, next.y), wallStunTriggered: true };
    }
    if (rt.chargeLeft <= 0) {
      rt.chargeChainCount += 1;
      if (rt.chargeChainCount < cfg.maxCharges) {
        const ndx = px - next.x;
        const ndy = py - next.y;
        const nd = Math.hypot(ndx, ndy) || 1;
        rt.state = 'telegraph';
        rt.timerMs = 0;
        rt.chargeDirX = ndx / nd;
        rt.chargeDirY = ndy / nd;
        return {
          ...baseTribOutput(next.x, next.y),
          telegraphAction: 'start_line',
          telegraphX: next.x, telegraphY: next.y,
          telegraphDirX: rt.chargeDirX, telegraphDirY: rt.chargeDirY,
          telegraphLength: cfg.chargeDistance, telegraphWidth: cfg.chargeWidth,
        };
      }
      rt.state = 'chase';
      rt.timerMs = 0;
      rt.chargeChainCount = 0;
      return {
        ...baseTribOutput(next.x, next.y),
        bullets: buildRingBullets(next.x, next.y, cfg.gravelCount, Math.atan2(py - next.y, px - next.x), cfg.gravelSpeed, cfg.gravelRadius, cfg.gravelDamage),
      };
    }
    return baseTribOutput(next.x, next.y);
  }

  const moved = clampToArena(input.x + (dx / dist) * input.speed * moveScale * dt, input.y + (dy / dist) * input.speed * moveScale * dt, radius, bounds);
  rt.timerMs += dtMs;
  if (rt.timerMs >= cfg.cooldownMs) {
    rt.state = 'telegraph';
    rt.timerMs = 0;
    rt.chargeChainCount = 0;
    rt.chargeDirX = dx / dist;
    rt.chargeDirY = dy / dist;
    return {
      ...baseTribOutput(moved.x, moved.y),
      telegraphAction: 'start_line',
      telegraphX: moved.x, telegraphY: moved.y,
      telegraphDirX: rt.chargeDirX, telegraphDirY: rt.chargeDirY,
      telegraphLength: cfg.chargeDistance, telegraphWidth: cfg.chargeWidth,
    };
  }
  return baseTribOutput(moved.x, moved.y);
}

export function stepThunderLord(input: TribBossStepInput, activePillarCount: number): TribBossStepOutput {
  const cfg = TRIBULATION_PARAMS.thunderLord;
  const { rt, dtMs, dt, px, py, moveScale, bounds, radius } = input;
  if (rt.state === 'telegraph') {
    rt.timerMs += dtMs;
    if (rt.timerMs < cfg.telegraphMs) return baseTribOutput(input.x, input.y);
    rt.timerMs = 0;
    rt.state = 'chase';
    const aim = Math.atan2(py - rt.targetY, px - rt.targetX);
    return {
      ...baseTribOutput(rt.targetX, rt.targetY),
      telegraphAction: 'end',
      bullets: buildRingBullets(rt.targetX, rt.targetY, cfg.teleportRingCount, aim, cfg.teleportBulletSpeed, cfg.teleportBulletRadius, cfg.teleportBulletDamage),
    };
  }

  const dx = px - input.x;
  const dy = py - input.y;
  const dist = Math.hypot(dx, dy) || 1;
  const moved = clampToArena(input.x + (dx / dist) * input.speed * moveScale * dt, input.y + (dy / dist) * input.speed * moveScale * dt, radius, bounds);

  let spawnPillar: { x: number; y: number } | null = null;
  rt.pillarTimerMs += dtMs;
  if (rt.pillarTimerMs >= cfg.pillarCooldownMs) {
    rt.pillarTimerMs -= cfg.pillarCooldownMs;
    if (activePillarCount < cfg.pillarMaxCount) {
      const ang = Math.atan2(moved.y - py, moved.x - px) + (rt.pillarIndex * Math.PI * 2) / 3 + 0.5;
      rt.pillarIndex += 1;
      spawnPillar = clampToArena(px + Math.cos(ang) * cfg.pillarPlaceRadius, py + Math.sin(ang) * cfg.pillarPlaceRadius, 28, bounds);
    }
  }

  rt.timerMs += dtMs;
  if (rt.timerMs >= cfg.teleportCooldownMs) {
    const ang = Math.atan2(moved.y - py, moved.x - px) + Math.PI * 0.72;
    const dst = clampToArena(px + Math.cos(ang) * cfg.teleportRange, py + Math.sin(ang) * cfg.teleportRange, radius, bounds);
    rt.targetX = dst.x;
    rt.targetY = dst.y;
    rt.state = 'telegraph';
    rt.timerMs = 0;
    return {
      ...baseTribOutput(moved.x, moved.y),
      spawnPillar,
      telegraphAction: 'start_circle',
      telegraphX: dst.x, telegraphY: dst.y, telegraphRadius: radius + 14,
    };
  }
  return { ...baseTribOutput(moved.x, moved.y), spawnPillar };
}

export function stepTwinYang(input: TribBossStepInput): TribBossStepOutput {
  const cfg = TRIBULATION_PARAMS.twinFiends;
  const { rt, dtMs, dt, px, py, playerRadius, moveScale, bounds, radius } = input;
  const speedMul = rt.enraged ? cfg.enrageSpeedMul : 1;
  const cdMul = rt.enraged ? cfg.enrageCdMul : 1;
  const bonus = rt.enraged ? cfg.enrageBonusBullets : 0;

  if (rt.state === 'telegraph') {
    rt.timerMs += dtMs;
    if (rt.timerMs < cfg.telegraphMs) return baseTribOutput(input.x, input.y);
    rt.timerMs = 0;
    if (rt.yangNextSkill === 'charge') {
      rt.state = 'charge';
      rt.chargeLeft = cfg.yangChargeDistance;
      return { ...baseTribOutput(input.x, input.y), telegraphAction: 'end' };
    }
    rt.state = 'chase';
    rt.yangNextSkill = 'charge';
    const hitR = cfg.yangSlamRadius + playerRadius;
    const directDamage = distanceSq(rt.targetX, rt.targetY, px, py) <= hitR * hitR ? cfg.yangSlamDamage : 0;
    const bullets = buildRingBullets(
      rt.targetX, rt.targetY, cfg.yangBurstCount + bonus, Math.atan2(py - rt.targetY, px - rt.targetX),
      cfg.yangBulletSpeed, cfg.yangBulletRadius, cfg.yangBulletDamage,
    );
    return {
      ...baseTribOutput(input.x, input.y),
      telegraphAction: 'end',
      bullets,
      directDamage,
      slamExploded: { x: rt.targetX, y: rt.targetY, radius: cfg.yangSlamRadius },
    };
  }

  if (rt.state === 'charge') {
    const step = Math.min(rt.chargeLeft, cfg.yangChargeSpeed * speedMul * dt);
    const rawX = input.x + rt.chargeDirX * step;
    const rawY = input.y + rt.chargeDirY * step;
    const next = clampToArena(rawX, rawY, radius, bounds);
    rt.chargeLeft -= step;
    const hitWall = Math.abs(next.x - rawX) > 0.5 || Math.abs(next.y - rawY) > 0.5;
    if (rt.chargeLeft <= 0 || hitWall) {
      rt.state = 'chase';
      rt.timerMs = 0;
      rt.chargeLeft = 0;
      rt.yangNextSkill = 'slam';
    }
    return baseTribOutput(next.x, next.y);
  }

  const dx = px - input.x;
  const dy = py - input.y;
  const dist = Math.hypot(dx, dy) || 1;
  const moved = clampToArena(input.x + (dx / dist) * input.speed * speedMul * moveScale * dt, input.y + (dy / dist) * input.speed * speedMul * moveScale * dt, radius, bounds);
  rt.timerMs += dtMs;
  if (rt.timerMs >= Math.round(cfg.yangSkillCdMs * cdMul)) {
    rt.state = 'telegraph';
    rt.timerMs = 0;
    if (rt.yangNextSkill === 'charge') {
      rt.chargeDirX = dx / dist;
      rt.chargeDirY = dy / dist;
      return {
        ...baseTribOutput(moved.x, moved.y),
        telegraphAction: 'start_line',
        telegraphX: moved.x, telegraphY: moved.y,
        telegraphDirX: rt.chargeDirX, telegraphDirY: rt.chargeDirY,
        telegraphLength: cfg.yangChargeDistance, telegraphWidth: cfg.yangChargeWidth,
      };
    }
    rt.targetX = moved.x;
    rt.targetY = moved.y;
    return {
      ...baseTribOutput(moved.x, moved.y),
      telegraphAction: 'start_circle',
      telegraphX: moved.x, telegraphY: moved.y, telegraphRadius: cfg.yangSlamRadius,
    };
  }
  return baseTribOutput(moved.x, moved.y);
}

export function stepTwinYin(input: TribBossStepInput): TribBossStepOutput {
  const cfg = TRIBULATION_PARAMS.twinFiends;
  const { rt, dtMs, dt, px, py, moveScale, bounds, radius } = input;
  const speedMul = rt.enraged ? cfg.enrageSpeedMul : 1;
  const cdMul = rt.enraged ? cfg.enrageCdMul : 1;
  const fanCount = cfg.yinFanCount + (rt.enraged ? cfg.enrageBonusBullets : 0);

  const buildFan = (sx: number, sy: number): BossBulletSeed[] =>
    computeFanBulletDirs(Math.atan2(py - sy, px - sx), fanCount, cfg.yinFanSpreadDeg).map((d) => ({
      x: sx, y: sy, dirX: d.dirX, dirY: d.dirY, speed: cfg.yinBulletSpeed, radius: cfg.yinBulletRadius, damage: cfg.yinBulletDamage,
    }));

  if (rt.state === 'telegraph') {
    rt.timerMs += dtMs;
    if (rt.timerMs < cfg.telegraphMs) return baseTribOutput(input.x, input.y);
    rt.timerMs = 0;
    rt.yinShootTimerMs = 0;
    rt.state = 'chase';
    return { ...baseTribOutput(rt.targetX, rt.targetY), telegraphAction: 'end', bullets: buildFan(rt.targetX, rt.targetY) };
  }

  const dx = px - input.x;
  const dy = py - input.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  let vx = -uy;
  let vy = ux;
  if (dist < cfg.yinPreferredMinDist) { vx = -ux; vy = -uy; }
  else if (dist > cfg.yinPreferredMaxDist) { vx = ux; vy = uy; }
  const moved = clampToArena(input.x + vx * input.speed * speedMul * moveScale * dt, input.y + vy * input.speed * speedMul * moveScale * dt, radius, bounds);

  let bullets: BossBulletSeed[] = [];
  rt.yinShootTimerMs += dtMs;
  const shootCd = Math.round(cfg.yinFanCdMs * cdMul);
  if (rt.yinShootTimerMs >= shootCd) {
    rt.yinShootTimerMs -= shootCd;
    bullets = buildFan(moved.x, moved.y);
  }

  rt.timerMs += dtMs;
  if (rt.timerMs >= Math.round(cfg.yinTeleportCdMs * cdMul)) {
    const ang = Math.atan2(moved.y - py, moved.x - px) + Math.PI * 0.65;
    const dst = clampToArena(px + Math.cos(ang) * cfg.yinTeleportRange, py + Math.sin(ang) * cfg.yinTeleportRange, radius, bounds);
    rt.targetX = dst.x;
    rt.targetY = dst.y;
    rt.state = 'telegraph';
    rt.timerMs = 0;
    return {
      ...baseTribOutput(moved.x, moved.y),
      bullets,
      telegraphAction: 'start_circle',
      telegraphX: dst.x, telegraphY: dst.y, telegraphRadius: radius + 14,
    };
  }
  return { ...baseTribOutput(moved.x, moved.y), bullets };
}
