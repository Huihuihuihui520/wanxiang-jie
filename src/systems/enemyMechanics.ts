// v3.1 3 种新机制怪（三矢妖巫 / 赤炎自爆煞 / 玄盾石傀）纯逻辑（不依赖 Phaser）

import type { EnemyDef, EnemyKind } from '../data/types';
import { spreadAngles } from './targeting';
import { distanceSq } from './vec';

export const TRI_SHOOTER_DEFAULTS = {
  fanCount: 3,
  fanSpreadDeg: 36,
  bulletSpeed: 215,
  bulletRadius: 7,
  bulletDamage: 11,
  cooldownMs: 2500,
  stopRange: 230,
} as const;

export const BOMBER_DEFAULTS = {
  triggerRange: 78,
  telegraphMs: 700,
  explodeRadius: 88,
  explodeDamage: 22,
} as const;

export const WARDEN_AURA = {
  radius: 180,
  speedBonus: 0.2,
  speedMul: 1.2,
  damageReduction: 0.25,
  damageTakenMul: 0.75,
} as const;

export interface FanBulletDir {
  readonly dirX: number;
  readonly dirY: number;
  readonly angle: number;
}

/** 计算三矢妖巫扇形齐射的单位方向向量（如 3 发 36° => -18°, 0°, +18°） */
export function computeFanBulletDirs(baseAngle: number, count: number, spreadDeg: number): FanBulletDir[] {
  if (count <= 0) return [];
  if (count === 1) return [{ dirX: Math.cos(baseAngle), dirY: Math.sin(baseAngle), angle: baseAngle }];
  const stepRad = ((spreadDeg * Math.PI) / 180) / (count - 1);
  return spreadAngles(baseAngle, count, stepRad).map((angle) => ({
    dirX: Math.cos(angle),
    dirY: Math.sin(angle),
    angle,
  }));
}

/** 判断赤炎自爆煞是否进入近身引爆距离 */
export function shouldBomberTriggerProximity(
  ex: number,
  ey: number,
  px: number,
  py: number,
  triggerRange: number = BOMBER_DEFAULTS.triggerRange,
): boolean {
  return distanceSq(ex, ey, px, py) <= triggerRange * triggerRange;
}

export interface BomberHazardState {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  damage: number;
  remainingMs: number;
  durationMs: number;
}

export function createBomberHazard(
  x: number,
  y: number,
  radius: number = BOMBER_DEFAULTS.explodeRadius,
  damage: number = BOMBER_DEFAULTS.explodeDamage,
  telegraphMs: number = BOMBER_DEFAULTS.telegraphMs,
): BomberHazardState {
  const safeMs = Math.max(1, telegraphMs);
  return { active: true, x, y, radius, damage, remainingMs: safeMs, durationMs: safeMs };
}

export interface BomberHazardTick {
  readonly exploded: boolean;
  readonly hitPlayer: boolean;
  readonly damage: number;
}

/** 推进自爆煞 700ms 预警倒计时；归零时在半径内造成伤害 */
export function stepBomberHazard(
  h: BomberHazardState,
  dtMs: number,
  px: number,
  py: number,
  playerRadius: number,
  waveDmgMul: number,
): BomberHazardTick {
  if (!h.active) return { exploded: false, hitPlayer: false, damage: 0 };
  h.remainingMs -= dtMs;
  if (h.remainingMs > 0) return { exploded: false, hitPlayer: false, damage: 0 };
  h.active = false;
  const hitR = h.radius + playerRadius;
  const hitPlayer = distanceSq(h.x, h.y, px, py) <= hitR * hitR;
  const damage = hitPlayer ? Math.max(1, Math.round(h.damage * waveDmgMul)) : 0;
  return { exploded: true, hitPlayer, damage };
}

export interface AuraUnit {
  readonly id: number;
  readonly active: boolean;
  readonly kind: EnemyKind;
  readonly x: number;
  readonly y: number;
  readonly def?: Pick<EnemyDef, 'auraRadius'>;
}

export interface WardenAuraModifiers {
  readonly buffed: boolean;
  readonly speedMul: number;
  readonly damageTakenMul: number;
}

/** 判断目标是否受到玄盾石傀 180px 友军光环加成（石傀自身不吃光环且不互吃） */
export function isBuffedByWardenAura(target: AuraUnit, units: readonly AuraUnit[]): boolean {
  if (!target.active || target.kind === 'warden') return false;
  for (const u of units) {
    if (!u.active || u.kind !== 'warden' || u.id === target.id) continue;
    const r = u.def?.auraRadius ?? WARDEN_AURA.radius;
    if (distanceSq(target.x, target.y, u.x, u.y) <= r * r) return true;
  }
  return false;
}

export function resolveWardenAuraModifiers(target: AuraUnit, units: readonly AuraUnit[]): WardenAuraModifiers {
  const buffed = isBuffedByWardenAura(target, units);
  return {
    buffed,
    speedMul: buffed ? WARDEN_AURA.speedMul : 1,
    damageTakenMul: buffed ? WARDEN_AURA.damageTakenMul : 1,
  };
}

export function applyWardenDamageReduction(rawDamage: number, buffed: boolean): number {
  const mul = buffed ? WARDEN_AURA.damageTakenMul : 1;
  return Math.max(1, Math.round(rawDamage * mul));
}
