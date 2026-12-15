// S01–S15 全功法招式分发器：将周天出招事件转化为弹幕、光束、落星、场域与护盾动作

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { ARTIFACT_BY_ID } from '../data/artifacts';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import { SKILL_MECHANIC_PARAMS } from '../data/skillParams';
import { clampToArena } from '../systems/arena';
import { calcShieldCannonBonus } from '../systems/combat';
import { applyExposed, applyLightningRod, applyRoot, tickEarthPoise } from '../systems/enemyStatus';
import { spreadAngles } from '../systems/targeting';
import { distanceSq } from '../systems/vec';
import type { XinfaModifiers } from '../systems/xinfa';
import type { VfxId } from '../data/vfxCatalog';
import type { AttackCallbacks, CastToken, HitEnemyFn } from './AttackTypes';
import type { DeployableSystem } from './DeployableSystem';
import type { ReflectedBulletSeed } from './EnemyAux';
import type { EnemyInstance, EnemyManager } from './EnemyManager';
import type { GroundAndBeamSystem } from './GroundAndBeamSystem';
import type { PixelVfxPlayOpts, PlayPixelVfxFn } from './PixelVfxManager';
import type { ProjectileSpawn } from './ProjectileSystem';

export interface DispatchDeps {
  readonly enemies: EnemyManager;
  readonly deploy: DeployableSystem;
  readonly ground: GroundAndBeamSystem;
  readonly pixelVfx: PlayPixelVfxFn;
  readonly playAreaVfx: (id: VfxId, x: number, y: number, radius: number, opts?: Omit<PixelVfxPlayOpts, 'scale'>) => void;
  readonly mods: XinfaModifiers;
  readonly batchCounters: Map<number, number>;
  readonly getShield: () => number;
  readonly setShield: (next: number) => void;
  readonly spawnProj: (cfg: ProjectileSpawn) => void;
  readonly queueS04Shot: (delayMs: number, px: number, py: number, aim: number, dmg: number, token: CastToken, isFinal: boolean) => void;
  readonly queueEchoAftershock: (delayMs: number, sourceId: string, px: number, py: number, aim: number, dmg: number, token: CastToken) => void;
  readonly hitEnemy: HitEnemyFn;
  readonly strikeRod: (target: EnemyInstance, baseDmg: number, token: CastToken, chainLeft: number, visited: Set<number>) => void;
  readonly nextShareGroupId: () => number;
  readonly callbacks: AttackCallbacks;
}

export function resolveCastAim(
  defId: string,
  px: number,
  py: number,
  cursorAngle: number,
  mods: XinfaModifiers,
  enemies: EnemyManager,
): number {
  if (defId === 'S11') {
    const dense = enemies.findDensestBulletAngle(px, py, 160, Phaser.Math.DegToRad(SKILL_MECHANIC_PARAMS.S11.sectorAngleDeg));
    if (dense !== null) return dense;
  }
  if (mods.lineAimDirOn && ['S01', 'S02', 'S03', 'S05', 'S08', 'S11'].includes(defId)) return cursorAngle;
  const mode = defId === 'S04' || defId === 'S13' ? 'shooter_first'
    : defId === 'S05' || defId === 'S06' ? 'elite_or_tank' : 'lowest_hp';
  const target = enemies.findPriorityTarget(px, py, 640, mode);
  return target ? Math.atan2(target.y - py, target.x - px) : cursorAngle;
}

function withCannonBonus(token: CastToken, projCount: number, deps: DispatchDeps): { perDmg: number; extraPierce: number; nextToken: CastToken } {
  if (!deps.mods.shieldCannonOn || deps.getShield() <= 0) return { perDmg: 0, extraPierce: 0, nextToken: token };
  const res = calcShieldCannonBonus(deps.getShield(), projCount);
  deps.setShield(res.nextShield);
  const extraPierce = PASSIVE_MECHANIC_PARAMS.P17.bonusPierce;
  return { perDmg: res.perProjFlatDmg, extraPierce, nextToken: { ...token, shieldCannonBonusDmg: res.perProjFlatDmg, shieldCannonExtraPierce: extraPierce } };
}

export function dispatchGongfaCast(
  defId: string,
  px: number,
  py: number,
  aim: number,
  baseDmg: number,
  extraProj: number,
  token: CastToken,
  deps: DispatchDeps,
): void {
  const def = ARTIFACT_BY_ID[defId];
  const spdMul = token.speedMul ?? 1;
  const p = token.pressure;

  switch (defId) {
    case 'S01': {
      const m = SKILL_MECHANIC_PARAMS.S01;
      const count = def.baseProjectileCount + p * m.pressureExtraSwordsPerStack + extraProj;
      const c = withCannonBonus(token, count, deps);
      const nx = -Math.sin(aim); const ny = Math.cos(aim);
      const spd = def.baseSpeedPx * spdMul;
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * m.parallelGapPx;
        deps.spawnProj({
          x: px + nx * off, y: py + ny * off, vx: Math.cos(aim) * spd, vy: Math.sin(aim) * spd,
          radius: 12, damage: baseDmg + c.perDmg, knockback: def.knockback, lifeMs: 2600, pierceLeft: 999,
          behavior: 'sword', swordMaxDist: def.range * token.areaMul,
          swordOrbitMs: token.tier >= 3 ? m.tier3OrbitDurationMs : 0, swordDropScar: token.tier >= 4,
          isLineProj: true, token: c.nextToken,
        });
      }
      deps.pixelVfx('double_slash', px + Math.cos(aim) * 44, py + Math.sin(aim) * 44, { tint: token.colorHex, rotation: aim, scale: 0.7 });
      return;
    }
    case 'S02': {
      const m = SKILL_MECHANIC_PARAMS.S02;
      const count = def.baseProjectileCount + p * m.pressureExtraNeedlesPerStack + extraProj;
      const deg = Math.max(m.minSpreadDeg, m.baseSpreadDeg - p * m.pressureSpreadNarrowDegPerStack) * (1 - deps.mods.standSpreadNarrow);
      const angles = spreadAngles(aim, count, Phaser.Math.DegToRad(deg) / Math.max(1, count - 1));
      const c = withCannonBonus(token, count, deps);
      const spd = def.baseSpeedPx * spdMul;
      angles.forEach((a, idx) => {
        const isHeavy = token.tier >= 3 && (idx === 0 || idx === angles.length - 1 || idx === Math.floor(angles.length / 2));
        deps.spawnProj({
          x: px, y: py, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, radius: isHeavy ? 8 : 5,
          damage: baseDmg + c.perDmg, knockback: def.knockback * (isHeavy ? m.tier3HeavyKnockbackMult : 1),
          lifeMs: (def.range / spd) * 1100, pierceLeft: (isHeavy ? m.tier3HeavyPierce : 0) + c.extraPierce,
          splitOnHit: token.tier >= 4 ? m.tier4SplitCount : 0, behavior: 'straight', isLineProj: true, token: c.nextToken,
        });
      });
      return;
    }
    case 'S03': {
      const m = SKILL_MECHANIC_PARAMS.S03;
      const count = 1 + Math.floor(p / m.pressurePerExtraOrb) + extraProj;
      const c = withCannonBonus(token, count, deps);
      const spd = def.baseSpeedPx * spdMul;
      for (const a of spreadAngles(aim, count, 0.28)) {
        deps.spawnProj({
          x: px, y: py, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, radius: def.arcOrRadius,
          damage: baseDmg + c.perDmg, knockback: def.knockback, lifeMs: 3200, pierceLeft: c.extraPierce,
          bouncesLeft: def.baseWallBounces + p * m.pressureExtraBouncePerStack,
          bounceDmgGain: m.bounceDamageGainRatio, bounceSpeedGain: m.bounceSpeedGainRatio,
          burstOnExpire: token.tier >= 4 ? m.tier4FragmentCount : 0, behavior: 'straight', isLineProj: true, token: c.nextToken,
        });
      }
      return;
    }
    case 'S04': {
      const m = SKILL_MECHANIC_PARAMS.S04;
      const count = def.baseProjectileCount + p * m.pressureExtraShotsPerStack + extraProj;
      const c = withCannonBonus(token, count, deps);
      const stepMs = m.burstTotalWindowMs / Math.max(1, count);
      for (let i = 0; i < count; i++) {
        deps.queueS04Shot(i * stepMs, px, py, aim + (i - (count - 1) / 2) * 0.08, baseDmg + c.perDmg, c.nextToken, i === count - 1);
      }
      return;
    }
    case 'S05': {
      const m = SKILL_MECHANIC_PARAMS.S05;
      const halfW = (def.arcOrRadius + p * m.pressureExtraWidthPxPerStack) * token.areaMul;
      const len = def.range;
      const x2 = px + Math.cos(aim) * len; const y2 = py + Math.sin(aim) * len;
      deps.ground.drawBeam([{ x: px, y: py }, { x: x2, y: y2 }], token.colorHex, halfW * 2, m.beamVisualHoldMs);
      const pts: { x: number; y: number }[] = [{ x: px, y: py }, { x: x2, y: y2 }];
      if (token.tier >= 3) {
        const hitV = x2 < ARENA.left || x2 > ARENA.right;
        const rAng = hitV ? Math.PI - aim : -aim;
        const cx = Phaser.Math.Clamp(x2, ARENA.left + 8, ARENA.right - 8);
        const cy = Phaser.Math.Clamp(y2, ARENA.top + 8, ARENA.bottom - 8);
        pts.push({ x: cx + Math.cos(rAng) * 520, y: cy + Math.sin(rAng) * 520 });
        deps.ground.drawBeam([pts[1], pts[2]], token.colorHex, halfW * 1.7, m.beamVisualHoldMs);
      }
      let hitOrder = 0;
      for (const e of deps.enemies.active) {
        if (!e.active) continue;
        if (Math.abs((e.x - px) * Math.sin(aim) - (e.y - py) * Math.cos(aim)) <= halfW + e.radius && (e.x - px) * Math.cos(aim) + (e.y - py) * Math.sin(aim) >= -e.radius) {
          hitOrder += 1;
          deps.hitEnemy(e, Math.round(baseDmg * (1 + (hitOrder - 1) * m.pierceSequentialDmgGain)), px, py, def.knockback, token, false);
        }
      }
      for (const mirror of deps.deploy.mirrors) {
        if (!mirror.active) continue;
        const t = (mirror.x - px) * Math.cos(aim) + (mirror.y - py) * Math.sin(aim);
        if (t > 0 && t < len && Math.abs((mirror.x - px) * Math.sin(aim) - (mirror.y - py) * Math.cos(aim)) <= mirror.halfWidth + halfW) {
          for (const dAng of [-0.45, 0.45]) {
            const bx2 = mirror.x + Math.cos(aim + dAng) * 560; const by2 = mirror.y + Math.sin(aim + dAng) * 560;
            deps.ground.drawBeam([{ x: mirror.x, y: mirror.y }, { x: bx2, y: by2 }], token.colorHex, halfW, m.beamVisualHoldMs);
          }
        }
      }
      if (token.tier >= 4) deps.ground.scheduleDelayedBeamBlast(px, py, x2, y2, halfW, Math.round(baseDmg * m.tier4DelayedBlastDmgRatio), m.tier4DelayedBlastMs, token);
      return;
    }
    case 'S06': {
      const m = SKILL_MECHANIC_PARAMS.S06;
      const target = deps.enemies.findPriorityTarget(px, py, 560, 'elite_or_tank');
      const tx = target ? target.x : px + Math.cos(aim) * 260;
      const ty = target ? target.y : py + Math.sin(aim) * 260;
      const r = (def.arcOrRadius + p * m.pressureExtraRadiusPxPerStack) * token.areaMul;
      deps.ground.spawnLobStar(px, py, tx, ty, r, baseDmg, def.knockback, p >= m.pressureDoubleBounceThreshold, token);
      return;
    }
    case 'S07': {
      const m = SKILL_MECHANIC_PARAMS.S07;
      const dur = m.baseDurationMs + p * m.pressureExtraDurationMsPerStack;
      const targets = deps.enemies.active.filter((e) => e.active).sort((a, b) => distanceSq(px, py, a.x, a.y) - distanceSq(px, py, b.x, b.y));
      const count = token.tier >= 3 ? m.tier3RodCount : 1;
      for (let i = 0; i < Math.min(count, targets.length); i++) {
        applyLightningRod(targets[i].status, dur);
        deps.strikeRod(targets[i], Math.round(baseDmg * m.strikeDmgRatio), token, 1 + p * m.pressureChainJumpsPerStack, new Set());
      }
      return;
    }
    case 'S08': {
      const m = SKILL_MECHANIC_PARAMS.S08;
      const pos = clampToArena(px + Math.cos(aim) * 145, py + Math.sin(aim) * 145, 36, ARENA);
      deps.deploy.spawnMirror(pos.x, pos.y, aim, (def.arcOrRadius + p * m.pressureExtraWidthPxPerStack) * token.areaMul, m.baseDurationMs + p * m.pressureExtraDurationMsPerStack, token);
      return;
    }
    case 'S09': {
      const m = SKILL_MECHANIC_PARAMS.S09;
      const maxTargets = 4 + p * m.pressureExtraTargetsPerStack;
      const picked = deps.enemies.queryCircle(px, py, def.range).slice(0, maxTargets);
      if (picked.length === 0) return;
      const cx = picked.reduce((s, e) => s + e.x, 0) / picked.length;
      const cy = picked.reduce((s, e) => s + e.y, 0) / picked.length;
      const gid = token.tier >= 4 ? deps.nextShareGroupId() : 0;
      deps.ground.drawBeam(picked.map((e) => ({ x: e.x, y: e.y })), token.colorHex, 8, 240, 'chain');
      for (const e of picked) {
        if (!e.def.isBoss) { e.x = Phaser.Math.Linear(e.x, cx, 0.38); e.y = Phaser.Math.Linear(e.y, cy, 0.38); }
        applyRoot(e.status, m.rootDurationMs);
        applyExposed(e.status, p * m.pressureExposedCritBonusPerStack, m.exposedDurationMs);
        if (gid > 0) { e.status.shareGroupId = gid; e.status.shareDmgMs = m.tier4DamageShareMs; }
        deps.hitEnemy(e, baseDmg, px, py, 0, token, false);
      }
      if (token.tier >= 3) {
        deps.playAreaVfx('fx_bagua_pulse', cx, cy, m.tier3CenterBurstRadiusPx, { tint: token.colorHex });
        for (const e of deps.enemies.queryCircle(cx, cy, m.tier3CenterBurstRadiusPx)) deps.hitEnemy(e, Math.round(baseDmg * m.tier3CenterBurstDmgRatio), cx, cy, 80, token, false);
      }
      return;
    }
    case 'S10': {
      const m = SKILL_MECHANIC_PARAMS.S10;
      const pos = clampToArena(px + Math.cos(aim) * 110, py + Math.sin(aim) * 110, 40, ARENA);
      deps.deploy.spawnVortex(pos.x, pos.y, aim, (m.basePullRadiusPx + p * m.pressureExtraPullRadiusPxPerStack) * token.areaMul, m.baseAbsorbCap + p * m.pressureExtraAbsorbCapPerStack, baseDmg, m.baseDurationMs, token);
      return;
    }
    case 'S11': {
      const m = SKILL_MECHANIC_PARAMS.S11;
      const r = (def.range + p * m.pressureExtraRadiusPxPerStack) * token.areaMul;
      const ox = token.tier >= 3 ? px + Math.cos(aim) * m.tier3TravelDistPx * 0.5 : px;
      const oy = token.tier >= 3 ? py + Math.sin(aim) * m.tier3TravelDistPx * 0.5 : py;
      const seeds: ReflectedBulletSeed[] = [];
      const cleared = deps.enemies.clearBulletsInSector(ox, oy, aim, Phaser.Math.DegToRad(m.sectorAngleDeg), r, seeds);
      const cap = m.baseReflectCap + p * m.pressureExtraReflectCapPerStack;
      const blades = Math.min(cap, seeds.length);
      for (let i = 0; i < blades; i++) {
        const b = seeds[i];
        deps.spawnProj({
          x: b.x, y: b.y, vx: Math.cos(aim) * m.reflectBladeSpeedPx, vy: Math.sin(aim) * m.reflectBladeSpeedPx,
          radius: 8, damage: Math.round(baseDmg * m.reflectBladeDmgRatio), knockback: 90, lifeMs: 900, pierceLeft: 1,
          homingTurnRad: token.tier >= 4 ? 4.2 : 0, behavior: 'straight', token: { ...token, isDerived: true, batchId: null },
        });
      }
      if (cleared > 0) {
        deps.callbacks.onBulletCleared(ox, oy, cleared);
        if (token.tier >= 4) deps.callbacks.onApplySpeedBuff(Math.min(0.6, cleared * m.tier4MoveSpeedBuffPerClear), m.tier4MoveSpeedBuffMs);
      }
      deps.playAreaVfx('fx_whisk_sweep', ox, oy, r, { tint: token.colorHex, rotation: aim });
      for (const e of deps.enemies.queryCircle(ox, oy, r)) deps.hitEnemy(e, baseDmg, px, py, def.knockback, token, false);
      return;
    }
    case 'S12': {
      const m = SKILL_MECHANIC_PARAMS.S12;
      const old = deps.deploy.consumeAndListOldPlates(px, py);
      for (const plate of old) {
        const t = deps.enemies.findPriorityTarget(plate.x, plate.y, 480, 'shooter_first');
        const ang = t ? Math.atan2(t.y - plate.y, t.x - plate.x) : aim;
        deps.spawnProj({
          x: plate.x, y: plate.y, vx: Math.cos(ang) * 620, vy: Math.sin(ang) * 620, radius: 10,
          damage: plate.damage, knockback: 180, lifeMs: 1100, pierceLeft: 0, behavior: 'shieldThrow',
          enemyBouncesLeft: token.tier >= 4 ? m.tier4ThrowEnemyBounces : 0, token: { ...plate.token, isDerived: true, batchId: null },
        });
      }
      deps.callbacks.onAddShield({ amount: m.baseShieldGain + p * m.pressureExtraShieldPerStack, fromMystic: true });
      const plateCnt = Math.min(6, 2 + Math.floor(p / m.pressurePerExtraPlate));
      deps.deploy.spawnOrbitPlates(plateCnt, baseDmg, token);
      deps.playAreaVfx('fx_bagua_pulse', px, py, m.castPulseRadiusPx, { tint: token.colorHex });
      deps.pixelVfx('divine_shield', px, py, { tint: token.colorHex, scale: 0.72 });
      for (const e of deps.enemies.queryCircle(px, py, m.castPulseRadiusPx)) {
        if ((e.def.knockbackResist ?? 1) === 0 && tickEarthPoise(e.status)) deps.hitEnemy(e, Math.round(baseDmg * 0.8), px, py, 0, token, false);
        deps.hitEnemy(e, Math.round(baseDmg * 0.7), px, py, def.knockback, token, false);
      }
      return;
    }
    case 'S13': {
      const m = SKILL_MECHANIC_PARAMS.S13;
      const count = def.baseProjectileCount + extraProj;
      const c = withCannonBonus(token, count, deps);
      const spd = def.baseSpeedPx * spdMul;
      for (const a of spreadAngles(aim, count, 0.22)) {
        deps.spawnProj({
          x: px, y: py, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, radius: 8,
          damage: baseDmg + c.perDmg, knockback: def.knockback, lifeMs: 2200, pierceLeft: 999,
          behavior: 'boomerang', healPerCatch: m.baseHealPerNeedle + p, fullHpReboundsLeft: m.maxFullHpRebound,
          homingTurnRad: 1.8, token: c.nextToken,
        });
      }
      return;
    }
    case 'S15': {
      const m = SKILL_MECHANIC_PARAMS.S15;
      deps.deploy.spawnTurret(px, py, m.baseDurationMs + p * m.pressureExtraDurationMsPerStack, baseDmg, p, token);
      deps.playAreaVfx('fx_bagua_pulse', px, py, 56, { tint: token.colorHex });
      return;
    }
    default: {
      const bolts = ARTIFACT_BY_ID.S14.baseProjectileCount;
      for (const a of spreadAngles(aim, bolts, 0.26)) {
        deps.spawnProj({
          x: px, y: py, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, radius: 7,
          damage: Math.round(baseDmg * SKILL_MECHANIC_PARAMS.S14.fallbackBoltDmgRatio), knockback: 50,
          lifeMs: 850, pierceLeft: 0, behavior: 'straight', token,
        });
      }
    }
  }
}
