// v3.0 8 个无属性基础招式（W01–W08）执行器（近战直线/扇面、远程单点/穿透/扇形、术法波/落雷）

import Phaser from 'phaser';
import { BREAKTHROUGH_PARAMS } from '../data/breakthroughData';
import { getEffectiveSkillParams } from '../data/skillsData';
import type { SkillDef } from '../data/types';
import type { VfxId } from '../data/vfxCatalog';
import { calcEffectivePierce, calcSwordWaveDamage } from '../systems/breakthrough';
import { densestPoint, inSector, onSegment } from '../systems/geometry';
import { findNearest, spreadAngles } from '../systems/targeting';
import type { AttackCallbacks, CastToken, HitEnemyFn } from './AttackTypes';
import type { EnemyManager } from './EnemyManager';
import type { PixelVfxPlayOpts } from './PixelVfxManager';
import type { ProjectileSpawn } from './ProjectileSystem';

export interface SkillExecDeps {
  readonly enemies: EnemyManager;
  readonly spawnProj: (cfg: ProjectileSpawn) => void;
  readonly hitEnemy: HitEnemyFn;
  readonly pixelVfx: (id: VfxId, x: number, y: number, opts?: PixelVfxPlayOpts) => void;
  readonly playAreaVfx: (
    id: VfxId,
    x: number,
    y: number,
    radius: number,
    opts?: Omit<PixelVfxPlayOpts, 'scale'>,
  ) => void;
  readonly drawMeleeFlash: (
    kind: 'line' | 'sector',
    x: number,
    y: number,
    angle: number,
    range: number,
    widthOrArc: number,
    colorHex: number,
  ) => void;
  readonly callbacks: AttackCallbacks;
  readonly rangedBonusPierce: number;
  readonly meleeSwordWave: boolean;
}

/** 根据招式形态自动索敌（近战/远程找最近，落雷找范围最密集敌群） */
export function resolveSkillAim(
  skill: SkillDef,
  px: number,
  py: number,
  cursorAngle: number,
  enemies: EnemyManager,
): number {
  const searchRange = Math.max(skill.range, 360);
  const nearest = findNearest(px, py, enemies.active, searchRange);
  return nearest ? Math.atan2(nearest.y - py, nearest.x - px) : cursorAngle;
}

export function executeSkillCast(
  skill: SkillDef,
  px: number,
  py: number,
  aim: number,
  damage: number,
  token: CastToken,
  deps: SkillExecDeps,
): void {
  const eff = getEffectiveSkillParams(skill, token.tier);

  switch (skill.id) {
    case 'W01': {
      // 断玉短匕：近战直线快刺（宽 26px 矩形全穿透）
      const reach = eff.range * token.areaMul;
      const halfW = (eff.widthOrRadius * token.areaMul) / 2;
      const ex = px + Math.cos(aim) * reach;
      const ey = py + Math.sin(aim) * reach;
      deps.drawMeleeFlash('line', px, py, aim, reach, halfW * 2, token.colorHex);
      deps.pixelVfx('double_slash', px + Math.cos(aim) * (reach * 0.45), py + Math.sin(aim) * (reach * 0.45), {
        tint: token.colorHex,
        rotation: aim,
        scale: 0.65 * token.areaMul,
      });
      for (const e of deps.enemies.queryCircle(px + Math.cos(aim) * (reach * 0.5), py + Math.sin(aim) * (reach * 0.5), reach * 0.6 + halfW)) {
        if (onSegment(px, py, ex, ey, halfW, e.x, e.y, e.radius)) {
          deps.hitEnemy(e, damage, px, py, skill.knockback, token, false);
        }
      }
      if (deps.meleeSwordWave && !token.isDerived) spawnDerivedSwordWave(px, py, aim, damage, token, deps);
      if (token.batchId !== null) deps.callbacks.onReleaseBatch(token.batchId);
      return;
    }

    case 'W02':
    case 'W03': {
      // 玄铁重剑（110°）/ 镇岳重锤（140°）：近战扇面全穿透
      const reach = eff.range * token.areaMul;
      const arcRad = Phaser.Math.DegToRad(skill.arcDeg);
      deps.drawMeleeFlash('sector', px, py, aim, reach, arcRad, token.colorHex);
      deps.playAreaVfx('fx_whisk_sweep', px, py, reach * 0.92, {
        tint: token.colorHex,
        rotation: aim,
      });
      if (skill.id === 'W03') {
        const cx = px + Math.cos(aim) * (reach * 0.55);
        const cy = py + Math.sin(aim) * (reach * 0.55);
        deps.playAreaVfx('fx_star_impact', cx, cy, reach * 0.45, { tint: token.colorHex });
      }
      for (const e of deps.enemies.queryCircle(px, py, reach)) {
        if (inSector(px, py, aim, arcRad, reach, e.x, e.y, e.radius)) {
          deps.hitEnemy(e, damage, px, py, skill.knockback, token, false);
        }
      }
      if (deps.meleeSwordWave && !token.isDerived) spawnDerivedSwordWave(px, py, aim, damage, token, deps);
      if (token.batchId !== null) deps.callbacks.onReleaseBatch(token.batchId);
      return;
    }

    case 'W04': {
      // 连珠飞针：极速单点小圆弹（r=5px，速 760）
      const spd = skill.projectileSpeed;
      deps.spawnProj({
        x: px,
        y: py,
        vx: Math.cos(aim) * spd,
        vy: Math.sin(aim) * spd,
        radius: eff.widthOrRadius * token.areaMul,
        damage,
        knockback: skill.knockback,
        lifeMs: (eff.range / spd) * 1050,
        pierceLeft: calcEffectivePierce(skill.category, eff.basePierce, deps.rangedBonusPierce),
        vfxId: 'proj_needle',
        token,
      });
      return;
    }

    case 'W05': {
      // 穿云重矢：高速直线长箭（r=7px，速 820，3 穿 / 4 阶 5 穿）
      const spd = skill.projectileSpeed;
      deps.spawnProj({
        x: px,
        y: py,
        vx: Math.cos(aim) * spd,
        vy: Math.sin(aim) * spd,
        radius: eff.widthOrRadius * token.areaMul,
        damage,
        knockback: skill.knockback,
        lifeMs: (eff.range / spd) * 1050,
        pierceLeft: calcEffectivePierce(skill.category, eff.basePierce, deps.rangedBonusPierce),
        vfxId: 'proj_flying_sword',
        token,
      });
      return;
    }

    case 'W06': {
      // 散花镖：40° 扇形齐射 5 发（4 阶 7 发）
      const spd = skill.projectileSpeed;
      const count = eff.projectileCount;
      const stepRad = Phaser.Math.DegToRad(skill.arcDeg) / Math.max(1, count - 1);
      const pierce = calcEffectivePierce(skill.category, eff.basePierce, deps.rangedBonusPierce);
      for (const ang of spreadAngles(aim, count, stepRad)) {
        deps.spawnProj({
          x: px,
          y: py,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          radius: eff.widthOrRadius * token.areaMul,
          damage,
          knockback: skill.knockback,
          lifeMs: (eff.range / spd) * 1050,
          pierceLeft: pierce,
          vfxId: 'proj_needle',
          token,
        });
      }
      return;
    }

    case 'W07': {
      // 烈风符扇：宽 56px（4 阶 +25%）穿透月牙波，速 480
      const spd = skill.projectileSpeed;
      const halfW = (eff.widthOrRadius * token.areaMul) / 2;
      deps.spawnProj({
        x: px,
        y: py,
        vx: Math.cos(aim) * spd,
        vy: Math.sin(aim) * spd,
        radius: 12 * token.areaMul,
        lineHalfWidth: halfW,
        damage,
        knockback: skill.knockback,
        lifeMs: (eff.range / spd) * 1050,
        pierceLeft: eff.basePierce,
        vfxId: 'proj_qi_blade',
        token,
      });
      return;
    }

    case 'W08': {
      // 落雷法印：锁定怪群最密集处正圆瞬发落雷（r=72px，4 阶 +25%）
      const candidates = deps.enemies.queryCircle(px, py, eff.range);
      const best = densestPoint(candidates, eff.widthOrRadius);
      const tx = best ? best.x : px + Math.cos(aim) * Math.min(260, eff.range * 0.6);
      const ty = best ? best.y : py + Math.sin(aim) * Math.min(260, eff.range * 0.6);
      const radius = eff.widthOrRadius * token.areaMul;

      deps.pixelVfx('lightning_strike', tx, ty, { tint: token.colorHex, scale: 0.9 * token.areaMul });
      deps.playAreaVfx('fx_bagua_pulse', tx, ty, radius, { tint: token.colorHex });

      for (const e of deps.enemies.queryCircle(tx, ty, radius)) {
        deps.hitEnemy(e, damage, tx, ty, skill.knockback, token, false);
      }
      if (token.batchId !== null) deps.callbacks.onReleaseBatch(token.batchId);
      return;
    }
  }
}

/** 筑基·剑气纵横：近战额外发一道 50% 威力穿透剑气波（强制 isDerived=true 且 batchId=null） */
function spawnDerivedSwordWave(
  px: number,
  py: number,
  aim: number,
  primaryDamage: number,
  token: CastToken,
  deps: SkillExecDeps,
): void {
  const spd = BREAKTHROUGH_PARAMS.swordWaveSpeedPx;
  deps.spawnProj({
    x: px,
    y: py,
    vx: Math.cos(aim) * spd,
    vy: Math.sin(aim) * spd,
    radius: BREAKTHROUGH_PARAMS.swordWaveRadiusPx * token.areaMul,
    lineHalfWidth: BREAKTHROUGH_PARAMS.swordWaveHalfWidthPx * token.areaMul,
    damage: calcSwordWaveDamage(primaryDamage),
    knockback: BREAKTHROUGH_PARAMS.swordWaveKnockback,
    lifeMs: (BREAKTHROUGH_PARAMS.swordWaveRangePx / spd) * 1050,
    pierceLeft: 999,
    vfxId: 'proj_qi_blade',
    token: {
      ...token,
      batchId: null,
      isDerived: true,
    },
  });
}
